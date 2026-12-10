package com.revibeflip.dto;

import com.revibeflip.entity.enums.Role;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Requête de création d'un membre par un administrateur.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AdminCreateUserRequest {

    @NotBlank(message = "Le prénom est obligatoire.")
    @Size(max = 60, message = "Le prénom ne peut pas dépasser 60 caractères.")
    private String firstName;

    @NotBlank(message = "Le nom est obligatoire.")
    @Size(max = 60, message = "Le nom ne peut pas dépasser 60 caractères.")
    private String lastName;

    @NotBlank(message = "Le numéro de téléphone est obligatoire.")
    @Pattern(regexp = "^\\+?[1-9][0-9\\s.-]{6,19}$", message = "Format de téléphone invalide (ex: +221771234567).")
    private String phone;

    @Email(message = "Format d'adresse e-mail invalide.")
    @Size(max = 120, message = "L'adresse e-mail ne peut pas dépasser 120 caractères.")
    private String email;

    @NotBlank(message = "Le mot de passe est obligatoire.")
    @Size(min = 8, max = 100, message = "Le mot de passe doit contenir entre 8 et 100 caractères.")
    private String password;

    private Role role;

    @Size(max = 10, message = "Le code pays ne peut pas dépasser 10 caractères.")
    private String countryCode;

    @Size(max = 100, message = "La ville ne peut pas dépasser 100 caractères.")
    private String city;

    @Size(max = 200, message = "L'adresse ne peut pas dépasser 200 caractères.")
    private String address;
}
