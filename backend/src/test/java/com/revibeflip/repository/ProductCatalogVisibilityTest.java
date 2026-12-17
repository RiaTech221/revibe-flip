package com.revibeflip.repository;

import com.revibeflip.entity.Category;
import com.revibeflip.entity.Country;
import com.revibeflip.entity.Product;
import com.revibeflip.entity.User;
import com.revibeflip.entity.enums.DeliveryMode;
import com.revibeflip.entity.enums.DeliveryStatus;
import com.revibeflip.entity.enums.ProductCondition;
import com.revibeflip.entity.enums.ProductStatus;
import com.revibeflip.entity.enums.Role;
import com.revibeflip.service.DeliveryStateMachine;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DataJpaTest
class ProductCatalogVisibilityTest {

    @Autowired private ProductRepository productRepository;
    @Autowired private CategoryRepository categoryRepository;
    @Autowired private CountryRepository countryRepository;
    @Autowired private UserRepository userRepository;

    @Test
    void searchProducts_includesActiveListingsEvenWhenCountryIsNull() {
        Country sn = countryRepository.save(Country.builder()
                .code("SN").name("Sénégal").phoneCode("+221").currency("XOF").active(true).build());
        Category cat = categoryRepository.save(Category.builder()
                .name("Femmes").slug("femmes-vis-test").active(true).displayOrder(1).build());
        User collabWithoutCountry = userRepository.save(User.builder()
                .firstName("Collab").lastName("Vendeur").phone("+221770001122")
                .role(Role.ROLE_COLLABORATOR).isVerified(true).isSuspended(false).build());

        Product noCountryProduct = productRepository.save(Product.builder()
                .title("Robe Wax Sans Pays")
                .description("Article publié par un compte sans pays renseigné")
                .price(BigDecimal.valueOf(12000))
                .condition(ProductCondition.VERY_GOOD)
                .status(ProductStatus.ACTIVE)
                .seller(collabWithoutCountry)
                .category(cat)
                .country(null)
                .build());

        Product snProduct = productRepository.save(Product.builder()
                .title("Sneakers Dakar")
                .description("Article avec pays Sénégal")
                .price(BigDecimal.valueOf(18000))
                .condition(ProductCondition.GOOD)
                .status(ProductStatus.ACTIVE)
                .seller(collabWithoutCountry)
                .category(cat)
                .country(sn)
                .build());

        // Sans filtre pays : les 2 produits (dont celui avec country=null) doivent apparaître
        Page<Product> all = productRepository.searchProducts(
                null, null, null, null, null, null, null, null, PageRequest.of(0, 20)
        );
        assertThat(all.getContent())
                .extracting(Product::getId)
                .contains(noCountryProduct.getId(), snProduct.getId());

        // Avec filtre pays SN : seul l'article SN apparaît
        Page<Product> snOnly = productRepository.searchProducts(
                null, null, null, null, null, null, null, "SN", PageRequest.of(0, 20)
        );
        assertThat(snOnly.getContent())
                .extracting(Product::getId)
                .contains(snProduct.getId())
                .doesNotContain(noCountryProduct.getId());
    }

    @Test
    void deliveryStateMachine_allowsDirectHandoverCompletionWhileKeepingHomeDeliveryStrict() {
        assertThat(DeliveryStateMachine.canTransition(
                DeliveryStatus.PENDING, DeliveryStatus.DELIVERED, DeliveryMode.DIRECT_HANDOVER)).isTrue();
        assertThat(DeliveryStateMachine.canTransition(
                DeliveryStatus.PICKED_UP, DeliveryStatus.DELIVERED, DeliveryMode.DIRECT_HANDOVER)).isTrue();

        assertThat(DeliveryStateMachine.canTransition(
                DeliveryStatus.PENDING, DeliveryStatus.DELIVERED, DeliveryMode.HOME_DELIVERY)).isFalse();
        assertThatThrownBy(() -> DeliveryStateMachine.validateTransition(
                DeliveryStatus.PENDING, DeliveryStatus.DELIVERED, DeliveryMode.HOME_DELIVERY))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
