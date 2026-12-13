package com.ecare.backend.dto.account;

/** Answer of creating an account. The temporary password is shown only here, once. */
public record CreatedAccountResponse(AccountDetail account, String temporaryPassword) {
}
