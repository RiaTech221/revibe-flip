package com.revibeflip.repository;

import com.revibeflip.entity.MaintainerAlertEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface MaintainerAlertEventRepository extends JpaRepository<MaintainerAlertEvent, Long> {
    List<MaintainerAlertEvent> findTop50ByOrderByCreatedAtDesc();
}
