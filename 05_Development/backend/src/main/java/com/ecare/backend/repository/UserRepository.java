package com.ecare.backend.repository;

import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserRole;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserRepository extends JpaRepository<User, Integer> {

    /** Accounts with one of the roles, by name; used by the account screens. */
    List<User> findByRoleInOrderByFullNameAsc(Collection<UserRole> roles);

    Optional<User> findByPhone(String phone);

    /** CCCD is unique in the database (UQ_User_CCCD). */
    Optional<User> findByCccd(String cccd);

    /** Email is unique in the database (UQ_User_email, ignoring upper/lower case). */
    Optional<User> findByEmailIgnoreCase(String email);
}
