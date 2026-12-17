package com.revibeflip.service;

import com.revibeflip.dto.CreateProductRequest;
import com.revibeflip.dto.ProductDto;
import com.revibeflip.dto.UpdateProductRequest;
import com.revibeflip.entity.Category;
import com.revibeflip.entity.Country;
import com.revibeflip.entity.Product;
import com.revibeflip.entity.ProductImage;
import com.revibeflip.entity.User;
import com.revibeflip.entity.enums.ProductCondition;
import com.revibeflip.entity.enums.ProductStatus;
import com.revibeflip.repository.CartItemRepository;
import com.revibeflip.repository.CategoryRepository;
import com.revibeflip.repository.ChatOfferRepository;
import com.revibeflip.repository.ConversationRepository;
import com.revibeflip.repository.CountryRepository;
import com.revibeflip.repository.OrderItemRepository;
import com.revibeflip.repository.OrderRepository;
import com.revibeflip.repository.ProductImageRepository;
import com.revibeflip.repository.ProductRepository;
import com.revibeflip.repository.ReportRepository;
import com.revibeflip.security.SafeMediaService;
import com.revibeflip.service.storage.ImageCleanupService;
import lombok.RequiredArgsConstructor;
import com.revibeflip.security.PaginationValidator;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

/**
 * Service métier de gestion du catalogue d'annonces, modération, recherche et filtres de pertinence.
 */
@Service
@RequiredArgsConstructor
public class ProductService {

    private final ProductRepository productRepository;
    private final CategoryRepository categoryRepository;
    private final ProductModificationPolicyService policyService;
    private final SellerEligibilityService sellerEligibilityService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private FeatureGuard featureGuard;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private ImageCleanupService imageCleanupService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private CountryRepository countryRepository;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private OrderRepository orderRepository;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private OrderItemRepository orderItemRepository;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private CartItemRepository cartItemRepository;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private ChatOfferRepository chatOfferRepository;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private ConversationRepository conversationRepository;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private ReportRepository reportRepository;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private ProductImageRepository productImageRepository;

    public Page<ProductDto> searchProducts(
            String query,
            Long categoryId,
            ProductCondition condition,
            BigDecimal minPrice,
            BigDecimal maxPrice,
            String size,
            String city,
            String countryCode,
            int page,
            int sizeLimit,
            String sortBy,
            String sortDirection
    ) {
        Pageable pageable = PaginationValidator.validateAndCreate(
                page, sizeLimit, sortBy, sortDirection,
                PaginationValidator.PRODUCT_SORT_FIELDS, "createdAt", Sort.Direction.DESC
        );

        String cleanQuery = (query != null && !query.trim().isEmpty()) ? query.trim() : null;
        String cleanSize = (size != null && !size.trim().isEmpty()) ? size.trim() : null;
        String cleanCity = (city != null && !city.trim().isEmpty()) ? city.trim() : null;
        String cleanCountry = (countryCode != null && !countryCode.trim().isEmpty()) ? countryCode.trim() : null;

        Page<Product> productPage = productRepository.searchProducts(
                cleanQuery, categoryId, condition, minPrice, maxPrice, cleanSize, cleanCity, cleanCountry, pageable);

        return productPage.map(ProductDto::fromEntityPublic);
    }

    @Transactional
    public ProductDto getProductById(Long id) {
        Product product = productRepository.findById(id)
                .orElseThrow(() -> new java.util.NoSuchElementException("Article non trouvé avec l'identifiant " + id));

        // SEC-18 : Ne jamais exposer publiquement les brouillons ni les annonces désactivées
        if (product.getStatus() == ProductStatus.DRAFT || product.getStatus() == ProductStatus.INACTIVE) {
            throw new java.util.NoSuchElementException("Article introuvable ou indisponible.");
        }

        // Increment view count
        product.setViewCount(product.getViewCount() + 1);
        productRepository.save(product);

        return ProductDto.fromEntityPublic(product);
    }

    @Transactional
    public ProductDto createProduct(CreateProductRequest request, User seller) {
        if (featureGuard != null) featureGuard.assertEnabled(com.revibeflip.entity.enums.PlatformFeature.LISTING_PUBLICATION);
        sellerEligibilityService.assertEligibleToSell(seller);
        Category category = categoryRepository.findById(request.getCategoryId())
                .orElseThrow(() -> new IllegalArgumentException("Catégorie non trouvée."));

        Country country = seller.getCountry();
        if (country == null && countryRepository != null) {
            country = countryRepository.findByCode("SN").orElse(null);
        }

        Product product = Product.builder()
                .title(request.getTitle().trim())
                .description(request.getDescription() != null ? request.getDescription().trim() : "")
                .price(request.getPrice())
                .originalPrice(request.getOriginalPrice())
                .brand(request.getBrand() != null ? request.getBrand().trim() : null)
                .size(request.getSize() != null ? request.getSize().trim() : null)
                .color(request.getColor() != null ? request.getColor().trim() : null)
                .defects(request.getDefects() != null && !request.getDefects().isBlank() ? request.getDefects().trim() : null)
                .measurements(request.getMeasurements() != null && !request.getMeasurements().isBlank() ? request.getMeasurements().trim() : null)
                .condition(request.getCondition())
                .status(ProductStatus.ACTIVE)
                .seller(seller)
                .category(category)
                .country(country)
                .locationCity(request.getLocationCity() != null && !request.getLocationCity().isBlank() ?
                        request.getLocationCity().trim() : seller.getCity())
                .viewCount(0)
                .images(new ArrayList<>())
                .build();

        if (request.getImageUrls() != null && !request.getImageUrls().isEmpty()) {
            addValidatedImages(product, request.getImageUrls());
        }

        Product saved = productRepository.save(product);
        return ProductDto.fromEntity(saved);
    }

    @Transactional
    public ProductDto updateProduct(Long id, UpdateProductRequest request, User user) {
        Product product = productRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Article non trouvé."));

        policyService.validateProductModification(
                product,
                user,
                request.getPrice(),
                request.getTitle(),
                request.getCategoryId(),
                request.getCondition()
        );

        if (request.getStatus() != null && request.getStatus() != product.getStatus()) {
            if (request.getStatus() == ProductStatus.ACTIVE && featureGuard != null) {
                featureGuard.assertEnabled(com.revibeflip.entity.enums.PlatformFeature.LISTING_PUBLICATION);
            }
            policyService.validateStatusChange(product, user, request.getStatus());
            if (request.getStatus() == ProductStatus.ACTIVE && user.getRole() != com.revibeflip.entity.enums.Role.ROLE_ADMIN) {
                sellerEligibilityService.assertEligibleToSell(user);
            }
            product.setStatus(request.getStatus());
        }

        if (request.getTitle() != null) product.setTitle(request.getTitle().trim());
        if (request.getDescription() != null) product.setDescription(request.getDescription().trim());
        if (request.getPrice() != null) product.setPrice(request.getPrice());
        if (request.getOriginalPrice() != null) product.setOriginalPrice(request.getOriginalPrice());
        if (request.getBrand() != null) product.setBrand(request.getBrand().trim());
        if (request.getSize() != null) product.setSize(request.getSize().trim());
        if (request.getColor() != null) product.setColor(request.getColor().trim());
        if (request.getDefects() != null) product.setDefects(request.getDefects().trim());
        if (request.getMeasurements() != null) product.setMeasurements(request.getMeasurements().trim());
        if (request.getCondition() != null) product.setCondition(request.getCondition());
        if (request.getLocationCity() != null) product.setLocationCity(request.getLocationCity().trim());

        if (request.getCategoryId() != null) {
            Category category = categoryRepository.findById(request.getCategoryId())
                    .orElseThrow(() -> new IllegalArgumentException("Catégorie non trouvée."));
            product.setCategory(category);
        }

        List<String> previousImageUrls = null;
        if (request.getImageUrls() != null) {
            previousImageUrls = product.getImages().stream()
                    .map(ProductImage::getImageUrl)
                    .collect(Collectors.toList());
            product.getImages().clear();
            addValidatedImages(product, request.getImageUrls());
        }

        Product updated = productRepository.save(product);
        if (previousImageUrls != null && imageCleanupService != null) {
            List<String> currentImageUrls = updated.getImages().stream()
                    .map(ProductImage::getImageUrl)
                    .collect(Collectors.toList());
            imageCleanupService.scheduleDeleteRemoved(previousImageUrls, currentImageUrls);
        }
        return ProductDto.fromEntity(updated);
    }

    @Transactional
    public void deleteProduct(Long id, User user) {
        Product product = productRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Article non trouvé."));

        policyService.validateProductDeletion(product, user);

        if ((orderRepository != null && orderRepository.existsByProductId(id))
                || (orderItemRepository != null && orderItemRepository.existsByProductId(id))) {
            throw new IllegalStateException(
                    "Action impossible : cette annonce est liée à une ou plusieurs commandes. Vous pouvez la désactiver à la place."
            );
        }

        List<String> imageUrls = product.getImages().stream()
                .map(ProductImage::getImageUrl)
                .collect(Collectors.toList());
        if (cartItemRepository != null) cartItemRepository.deleteByProductId(id);
        if (chatOfferRepository != null) chatOfferRepository.deleteByProductId(id);
        if (conversationRepository != null) {
            conversationRepository.clearProduct(id);
            conversationRepository.deleteConversationProductRefs(id);
        }
        if (reportRepository != null) reportRepository.clearReportedProduct(id);
        if (productImageRepository != null) productImageRepository.deleteByProductId(id);
        productRepository.delete(product);
        if (imageCleanupService != null) {
            imageCleanupService.scheduleDeleteAll(imageUrls);
        }
    }

    public List<ProductDto> getSellerProducts(Long sellerId) {
        return productRepository.findBySellerIdOrderByCreatedAtDesc(sellerId)
                .stream()
                .filter(p -> p.getStatus() != ProductStatus.DRAFT && p.getStatus() != ProductStatus.INACTIVE)
                .map(ProductDto::fromEntityPublic)
                .collect(Collectors.toList());
    }

    private void addValidatedImages(Product product, List<String> imageUrls) {
        int order = 0;
        for (String url : imageUrls) {
            if (url != null && !url.isBlank()) {
                String trimmed = url.trim();
                if (!SafeMediaService.isAllowedImageUrl(trimmed)) {
                    throw new IllegalArgumentException("URL d'image non autorisée : " + trimmed);
                }
                ProductImage img = ProductImage.builder()
                        .product(product)
                        .imageUrl(trimmed)
                        .isPrimary(order == 0)
                        .displayOrder(order++)
                        .build();
                product.getImages().add(img);
            }
        }
    }
}
