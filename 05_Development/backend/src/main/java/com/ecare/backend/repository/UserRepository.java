package com.ecare.backend.repository;

import com.ecare.backend.entity.User;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserRepository extends JpaRepository<User, Integer> {

    Optional<User> findByPhone(String phone);

    /** Email is not unique in the database, so this can return several accounts. */
    List<User> findAllByEmailIgnoreCase(String email);
}
