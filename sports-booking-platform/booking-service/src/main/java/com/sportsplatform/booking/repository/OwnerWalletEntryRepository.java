package com.sportsplatform.booking.repository;
import com.sportsplatform.booking.entity.OwnerWalletEntry;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;
public interface OwnerWalletEntryRepository extends JpaRepository<OwnerWalletEntry, UUID> {
    boolean existsByReference(String reference);
    List<OwnerWalletEntry> findByOwnerIdOrderByCreatedAtDesc(UUID ownerId);
}
