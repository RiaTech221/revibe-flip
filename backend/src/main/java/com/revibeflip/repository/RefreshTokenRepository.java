package com.revibeflip.repository;

import com.revibeflip.entity.RefreshToken;
import com.revibeflip.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Optional;

@Repository
public interface RefreshTokenRepository extends JpaRepository<RefreshToken, Long> {

    Optional<RefreshToken> findByTokenHash(String tokenHash);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE RefreshToken rt SET rt.revoked = true WHERE rt.user = :user AND rt.revoked = false")
    void revokeAllByUser(@Param("user") User user);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("DELETE FROM RefreshToken rt WHERE rt.user.id = :userId")
    void deleteByUserId(@Param("userId") Long userId);

    @Modifying
    void deleteByExpiresAtBefore(LocalDateTime cutoff);

    long countByUserIdAndRevokedFalseAndExpiresAtAfter(Long userId, LocalDateTime now);

    long countByRevokedFalseAndExpiresAtAfter(LocalDateTime now);

    @Query("SELECT rt.user.id, COUNT(rt) FROM RefreshToken rt WHERE rt.revoked = false AND rt.expiresAt > :now GROUP BY rt.user.id")
    java.util.List<Object[]> countActiveSessionsGroupedByUser(@Param("now") LocalDateTime now);
}
