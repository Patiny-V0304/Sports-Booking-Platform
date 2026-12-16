package com.sportsplatform.booking.service;
import com.sportsplatform.booking.entity.OwnerAccount;
import com.sportsplatform.booking.repository.OwnerAccountRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import java.util.UUID;
@Service @RequiredArgsConstructor
public class OwnerAccountProvisioner {
    private final OwnerAccountRepository accounts;
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void ensure(UUID ownerId) {
        if (!accounts.existsById(ownerId)) accounts.saveAndFlush(new OwnerAccount(ownerId));
    }
}
