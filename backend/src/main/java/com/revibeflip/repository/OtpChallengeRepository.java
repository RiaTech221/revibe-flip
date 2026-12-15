package com.revibeflip.repository;

import com.revibeflip.entity.OtpChallenge;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Optional;

@Repository
public interface OtpChallengeRepository extends JpaRepository<OtpChallenge, Long> {

    Optional<OtpChallenge> findByPhone(String phone);

    @Modifying
    long deleteByOtpExpiresAtBefore(LocalDateTime dateTime);
}
