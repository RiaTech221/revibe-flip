package com.revibeflip.service;

import com.revibeflip.entity.MediaAsset;
import com.revibeflip.entity.User;
import com.revibeflip.entity.enums.Role;
import com.revibeflip.repository.MediaAssetRepository;
import com.revibeflip.service.storage.LocalImageStorageService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;

import java.io.IOException;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class MediaAssetServiceTest {

    @Mock private MediaAssetRepository mediaAssetRepository;

    private MediaAssetService mediaAssetService;
    private User adminUser;

    @BeforeEach
    void setUp() {
        mediaAssetService = new MediaAssetService(mediaAssetRepository, new LocalImageStorageService("uploads/media-test"));
        adminUser = User.builder().id(1L).email("admin@revibeflip.com").role(Role.ROLE_ADMIN).build();
    }

    @Test
    @DisplayName("Sécurité : Le format SVG est strictement refusé pour prévenir les attaques XSS par vecteur")
    void testSvgRejection() {
        MockMultipartFile svgFile = new MockMultipartFile(
                "file",
                "malicious.svg",
                "image/svg+xml",
                "<svg onload=\"alert('xss')\"></svg>".getBytes()
        );

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class, () ->
                mediaAssetService.uploadMedia(svgFile, "Logo SVG", adminUser)
        );

        assertTrue(ex.getMessage().contains("SVG est strictement refusé"));
    }

    @Test
    @DisplayName("Accessibilité : Le texte alternatif (altText) est obligatoire pour les images")
    void testAltTextMandatoryForImages() {
        MockMultipartFile imageFile = new MockMultipartFile(
                "file",
                "photo.jpg",
                "image/jpeg",
                new byte[1024]
        );

        // Sans alt text
        assertThrows(IllegalArgumentException.class, () ->
                mediaAssetService.uploadMedia(imageFile, "", adminUser)
        );

        assertThrows(IllegalArgumentException.class, () ->
                mediaAssetService.uploadMedia(imageFile, "ab", adminUser)
        );
    }

    @Test
    @DisplayName("Upload valide : une image JPG avec altText est renommée et persistée avec succès")
    void testValidImageUpload() throws IOException {
        java.awt.image.BufferedImage img = new java.awt.image.BufferedImage(2, 2, java.awt.image.BufferedImage.TYPE_INT_RGB);
        java.io.ByteArrayOutputStream baos = new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(img, "jpg", baos);

        MockMultipartFile imageFile = new MockMultipartFile(
                "file",
                "robe-wax.jpg",
                "image/jpeg",
                baos.toByteArray()
        );

        when(mediaAssetRepository.save(any(MediaAsset.class))).thenAnswer(i -> {
            MediaAsset a = i.getArgument(0);
            a.setId(99L);
            return a;
        });

        var res = mediaAssetService.uploadMedia(imageFile, "Robe wax Woodin Dakar", adminUser);

        assertNotNull(res);
        assertEquals("Robe wax Woodin Dakar", res.getAltText());
        assertEquals("image/jpeg", res.getFileType());
        assertTrue(res.getFilename().endsWith(".jpg"));
        assertNotEquals("robe-wax.jpg", res.getFilename(), "Le nom doit être sécurisé et renommé");
    }

    @Test
    @DisplayName("Suppression média : supprime l'image sur le stockage actif (Cloudinary/local)")
    void testDeleteMediaAssetDeletesStoredImage() {
        com.revibeflip.service.storage.ImageStorageService storageMock = mock(com.revibeflip.service.storage.ImageStorageService.class);
        MediaAssetService serviceWithMock = new MediaAssetService(mediaAssetRepository, storageMock);

        MediaAsset asset = MediaAsset.builder()
                .id(42L)
                .filename("uuid.png")
                .fileType("image/png")
                .url("https://res.cloudinary.com/demo/image/upload/v1/revibeflip/cms/uuid.png")
                .build();
        when(mediaAssetRepository.findById(42L)).thenReturn(java.util.Optional.of(asset));

        serviceWithMock.adminDeleteMediaAsset(42L);

        verify(mediaAssetRepository).delete(asset);
        verify(storageMock).deleteByUrl("https://res.cloudinary.com/demo/image/upload/v1/revibeflip/cms/uuid.png");
    }
}
