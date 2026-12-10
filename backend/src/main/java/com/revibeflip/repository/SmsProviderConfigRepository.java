package com.revibeflip.repository;

import com.revibeflip.entity.SmsProviderConfig;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface SmsProviderConfigRepository extends JpaRepository<SmsProviderConfig, Long> {
    Optional<SmsProviderConfig> findFirstByOrderByIdAsc();
}
