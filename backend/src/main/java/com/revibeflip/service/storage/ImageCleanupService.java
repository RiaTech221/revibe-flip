package com.revibeflip.service.storage;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.Collection;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Objects;
import java.util.Set;

/**
 * Orchestre la suppression différée (après commit de transaction) des images supprimées ou remplacées
 * sur le fournisseur de stockage actif (Cloudinary ou disque local).
 *
 * <p>Garanties :
 * <ul>
 *   <li>Si une transaction SQL est active, la suppression physique n'est exécutée qu'après {@code afterCommit}
 *       afin de ne jamais supprimer une image si la base de données effectue un rollback.</li>
 *   <li>Toutes les erreurs de nettoyage sont absorbées et journalisées (best-effort) pour ne jamais casser
 *       une opération métier déjà validée.</li>
 * </ul>
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ImageCleanupService {

    private final ImageStorageService imageStorageService;

    /**
     * Planifie la suppression d'une image unique.
     */
    public void scheduleDelete(String imageUrl) {
        if (imageUrl == null || imageUrl.isBlank()) {
            return;
        }
        scheduleDeleteAll(Collections.singletonList(imageUrl));
    }

    /**
     * Planifie la suppression de l'ancienne image uniquement si elle a été remplacée ou effacée.
     */
    public void scheduleDeleteReplaced(String previousUrl, String currentUrl) {
        String prev = normalize(previousUrl);
        String curr = normalize(currentUrl);
        if (prev == null || Objects.equals(prev, curr)) {
            return;
        }
        scheduleDelete(prev);
    }

    /**
     * Planifie la suppression des images présentes dans {@code previousUrls} mais retirées de {@code currentUrls}.
     */
    public void scheduleDeleteRemoved(Collection<String> previousUrls, Collection<String> currentUrls) {
        if (previousUrls == null || previousUrls.isEmpty()) {
            return;
        }
        Set<String> kept = new LinkedHashSet<>();
        if (currentUrls != null) {
            for (String url : currentUrls) {
                String n = normalize(url);
                if (n != null) {
                    kept.add(n);
                }
            }
        }
        Set<String> removed = new LinkedHashSet<>();
        for (String url : previousUrls) {
            String n = normalize(url);
            if (n != null && !kept.contains(n)) {
                removed.add(n);
            }
        }
        if (!removed.isEmpty()) {
            scheduleDeleteAll(removed);
        }
    }

    /**
     * Planifie la suppression d'un ensemble d'images (après commit si une transaction est en cours).
     */
    public void scheduleDeleteAll(Collection<String> imageUrls) {
        if (imageUrls == null || imageUrls.isEmpty()) {
            return;
        }
        Set<String> uniqueUrls = new LinkedHashSet<>();
        for (String url : imageUrls) {
            String n = normalize(url);
            if (n != null) {
                uniqueUrls.add(n);
            }
        }
        if (uniqueUrls.isEmpty()) {
            return;
        }

        if (TransactionSynchronizationManager.isActualTransactionActive()
                && TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    deleteQuietly(uniqueUrls);
                }
            });
        } else {
            deleteQuietly(uniqueUrls);
        }
    }

    private void deleteQuietly(Set<String> urls) {
        for (String url : urls) {
            try {
                imageStorageService.deleteByUrl(url);
            } catch (Exception ex) {
                log.warn("Échec non bloquant du nettoyage de l'image {} : {}", url, ex.getMessage());
            }
        }
    }

    private static String normalize(String url) {
        if (url == null) {
            return null;
        }
        String trimmed = url.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
