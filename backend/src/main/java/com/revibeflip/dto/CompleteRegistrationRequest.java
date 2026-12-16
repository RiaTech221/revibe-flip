package com.revibeflip.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * DTO de requête pour finaliser une inscription après validation OTP :
 * le jeton de finalisation (délivré par verify-otp / skip-otp) prouve que
 * le numéro a été vérifié, le mot de passe crée réellement le compte.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CompleteRegistrationRequest {

    @NotBlank(message = "Le jeton de finalisation est obligatoire")
    private String registrationToken;

    @NotBlank(message = "Le mot de passe est obligatoire")
    @Size(max = 100)
    private String password;
}
