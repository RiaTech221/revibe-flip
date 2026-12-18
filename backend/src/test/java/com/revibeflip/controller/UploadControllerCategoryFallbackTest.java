package com.revibeflip.controller;

import com.revibeflip.service.storage.ImageStorageService;
import com.revibeflip.service.storage.ImageUploadService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.file.Path;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class UploadControllerCategoryFallbackTest {

    @TempDir
    Path emptyUploadDir;

    private UploadController controller;

    @BeforeEach
    void setUp() {
        ImageStorageService storageService = mock(ImageStorageService.class);
        when(storageService.normalizeContext(anyString())).thenCallRealMethod();
        ImageUploadService uploadService = mock(ImageUploadService.class);
        controller = new UploadController(storageService, uploadService);
        ReflectionTestUtils.setField(controller, "uploadDir", emptyUploadDir.toString());
    }

    @Test
    void servesBundledCategoryImageFromClasspathWhenUploadVolumeIsEmpty() {
        ResponseEntity<Resource> response = controller.getFileInContext("categories", "femmes.jpg");

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getHeaders().getContentType()).isEqualTo(MediaType.IMAGE_JPEG);
        assertThat(response.getHeaders().getFirst("X-Content-Type-Options")).isEqualTo("nosniff");
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().exists()).isTrue();
    }

    @Test
    void rejectsPathTraversalOnCategoriesFallback() {
        ResponseEntity<Resource> response = controller.getFileInContext("categories", "../application.properties");

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void returnsNotFoundForUnknownCategoryImage() {
        ResponseEntity<Resource> response = controller.getFileInContext("categories", "inexistant.jpg");

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }
}
