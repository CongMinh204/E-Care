package com.ecare.backend.repository;

import com.ecare.backend.entity.PasswordResetToken;
import com.ecare.backend.entity.User;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PasswordResetTokenRepository extends JpaRepository<PasswordResetToken, Integer> {

    /** The newest code of this account that has not been used yet (there is at most one). */
    Optional<PasswordResetToken> findFirstByUserAndUsedAtIsNullOrderByIdDesc(User user);
}
