package com.revibeflip.repository;

import com.revibeflip.entity.MaintainerAlertConfig;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface MaintainerAlertConfigRepository extends JpaRepository<MaintainerAlertConfig, Long> {
    Optional<MaintainerAlertConfig> findFirstByOrderByIdAsc();
}
