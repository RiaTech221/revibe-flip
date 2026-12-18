package com.revibeflip.service.storage;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class ImageCleanupServiceTest {

    @AfterEach
    void cleanupTxSync() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clearSynchronization();
        }
        TransactionSynchronizationManager.setActualTransactionActive(false);
    }

    @Test
    void scheduleDeleteReplaced_deletesOldUrlOnlyWhenChangedOrCleared() {
        ImageStorageService storage = mock(ImageStorageService.class);
        ImageCleanupService cleanup = new ImageCleanupService(storage);

        cleanup.scheduleDeleteReplaced(
                "https://res.cloudinary.com/demo/image/upload/v1/revibeflip/avatars/old.png",
                "https://res.cloudinary.com/demo/image/upload/v2/revibeflip/avatars/new.png"
        );
        cleanup.scheduleDeleteReplaced(
                "https://res.cloudinary.com/demo/image/upload/v2/revibeflip/avatars/same.png",
                "https://res.cloudinary.com/demo/image/upload/v2/revibeflip/avatars/same.png"
        );
        cleanup.scheduleDeleteReplaced(
                "https://res.cloudinary.com/demo/image/upload/v3/revibeflip/avatars/cleared.png",
                null
        );

        verify(storage).deleteByUrl("https://res.cloudinary.com/demo/image/upload/v1/revibeflip/avatars/old.png");
        verify(storage).deleteByUrl("https://res.cloudinary.com/demo/image/upload/v3/revibeflip/avatars/cleared.png");
        verify(storage, never()).deleteByUrl("https://res.cloudinary.com/demo/image/upload/v2/revibeflip/avatars/same.png");
    }

    @Test
    void scheduleDeleteRemoved_deletesOnlyRemovedProductImages() {
        ImageStorageService storage = mock(ImageStorageService.class);
        ImageCleanupService cleanup = new ImageCleanupService(storage);

        cleanup.scheduleDeleteRemoved(
                List.of(
                        "https://res.cloudinary.com/demo/image/upload/v1/revibeflip/products/keep.jpg",
                        "https://res.cloudinary.com/demo/image/upload/v1/revibeflip/products/remove1.jpg",
                        "https://res.cloudinary.com/demo/image/upload/v1/revibeflip/products/remove2.jpg"
                ),
                List.of(
                        "https://res.cloudinary.com/demo/image/upload/v1/revibeflip/products/keep.jpg",
                        "https://res.cloudinary.com/demo/image/upload/v2/revibeflip/products/added.jpg"
                )
        );

        verify(storage).deleteByUrl("https://res.cloudinary.com/demo/image/upload/v1/revibeflip/products/remove1.jpg");
        verify(storage).deleteByUrl("https://res.cloudinary.com/demo/image/upload/v1/revibeflip/products/remove2.jpg");
        verify(storage, never()).deleteByUrl("https://res.cloudinary.com/demo/image/upload/v1/revibeflip/products/keep.jpg");
        verify(storage, never()).deleteByUrl("https://res.cloudinary.com/demo/image/upload/v2/revibeflip/products/added.jpg");
    }

    @Test
    void scheduleDeleteAll_waitsForTransactionCommitAndSkipsOnRollback() {
        ImageStorageService storage = mock(ImageStorageService.class);
        ImageCleanupService cleanup = new ImageCleanupService(storage);

        // 1. Transaction active : rien n'est supprimé avant le commit
        TransactionSynchronizationManager.initSynchronization();
        TransactionSynchronizationManager.setActualTransactionActive(true);

        cleanup.scheduleDelete("https://res.cloudinary.com/demo/image/upload/v1/revibeflip/products/tx-commit.jpg");
        verify(storage, never()).deleteByUrl(anyString());

        // Simulation du commit SQL
        List<TransactionSynchronization> syncs = new ArrayList<>(TransactionSynchronizationManager.getSynchronizations());
        for (TransactionSynchronization sync : syncs) {
            sync.afterCommit();
        }
        verify(storage).deleteByUrl("https://res.cloudinary.com/demo/image/upload/v1/revibeflip/products/tx-commit.jpg");

        // 2. Rollback : afterCommit n'est jamais appelé -> image préservée
        TransactionSynchronizationManager.clearSynchronization();
        TransactionSynchronizationManager.initSynchronization();
        TransactionSynchronizationManager.setActualTransactionActive(true);

        cleanup.scheduleDelete("https://res.cloudinary.com/demo/image/upload/v1/revibeflip/products/tx-rollback.jpg");
        List<TransactionSynchronization> rollbackSyncs = new ArrayList<>(TransactionSynchronizationManager.getSynchronizations());
        for (TransactionSynchronization sync : rollbackSyncs) {
            sync.afterCompletion(TransactionSynchronization.STATUS_ROLLED_BACK);
        }
        verify(storage, never()).deleteByUrl("https://res.cloudinary.com/demo/image/upload/v1/revibeflip/products/tx-rollback.jpg");
    }

    @Test
    void scheduleDeleteAll_continuesDeletingRemainingUrlsWhenOneThrows() {
        ImageStorageService storage = mock(ImageStorageService.class);
        doThrow(new RuntimeException("boom")).when(storage).deleteByUrl("url-1");
        ImageCleanupService cleanup = new ImageCleanupService(storage);

        cleanup.scheduleDeleteAll(List.of("url-1", "url-2"));

        verify(storage).deleteByUrl("url-1");
        verify(storage).deleteByUrl("url-2");
    }

    @Test
    void localImageStorageService_deleteByUrlDeletesLocalFileAndBlocksTraversal(@TempDir Path tempDir) throws Exception {
        LocalImageStorageService local = new LocalImageStorageService(tempDir.toString());
        String storedUrl = local.store("hello".getBytes(StandardCharsets.UTF_8), "products", ".png", "image/png");
        Path storedPath = tempDir.resolve(storedUrl.substring("/api/uploads/".length()));
        assertThat(Files.exists(storedPath)).isTrue();

        Path outsideFile = tempDir.getParent().resolve("outside-guard-" + System.nanoTime() + ".txt");
        Files.writeString(outsideFile, "keep");
        try {
            local.deleteByUrl("/api/uploads/../" + outsideFile.getFileName());
            assertThat(Files.exists(outsideFile)).isTrue();

            local.deleteByUrl(storedUrl);
            assertThat(Files.exists(storedPath)).isFalse();
        } finally {
            Files.deleteIfExists(outsideFile);
        }
    }
}
