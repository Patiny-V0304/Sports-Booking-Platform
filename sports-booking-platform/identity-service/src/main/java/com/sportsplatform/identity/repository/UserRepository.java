package com.sportsplatform.identity.repository;

import com.sportsplatform.identity.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface UserRepository extends JpaRepository<User, UUID> {
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("select u from User u where u.id = :id")
    Optional<User> findLockedById(@org.springframework.data.repository.query.Param("id") UUID id);
    boolean existsByEmailIgnoreCase(String email);
    boolean existsByPhone(String phone);
    boolean existsByEmail(String email);
    @org.springframework.data.jpa.repository.Query("select u from User u where u.phone = :phone or lower(u.email) = lower(:email)")
    Optional<User> findByPhoneOrEmail(@org.springframework.data.repository.query.Param("phone") String phone,
                                    @org.springframework.data.repository.query.Param("email") String email);

    @org.springframework.data.jpa.repository.Query("""
        select u from User u where lower(u.fullName) like lower(concat('%', :q, '%'))
          or lower(u.email) like lower(concat('%', :q, '%')) or u.phone like concat('%', :q, '%')
        order by u.createdAt desc, u.id
        """)
    org.springframework.data.domain.Page<User> search(@org.springframework.data.repository.query.Param("q") String q,
            org.springframework.data.domain.Pageable pageable);

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    Optional<User> findLockedByEmailIgnoreCase(String email);
}
