package com.revibeflip.service;

import com.revibeflip.repository.ContactMaskingEventRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.assertj.core.api.Assertions.assertThat;

@ExtendWith(MockitoExtension.class)
class ContactMaskingBotServiceTest {

    @Mock
    private ContactMaskingEventRepository eventRepository;

    private ContactMaskingBotService botService;

    @BeforeEach
    void setUp() {
        botService = new ContactMaskingBotService(eventRepository);
    }

    @Test
    @DisplayName("Masque les numéros sénégalais et internationaux sous diverses formes par 'numéro masqué'")
    void masksSenegalAndInternationalPhones() {
        var r1 = botService.sanitizeText("Appelle moi au 77 123 45 67 stp");
        assertThat(r1.masked()).isTrue();
        assertThat(r1.sanitizedText()).isEqualTo("Appelle moi au numéro masqué stp");

        var r2 = botService.sanitizeText("Mon numéro est 781234567");
        assertThat(r2.masked()).isTrue();
        assertThat(r2.sanitizedText()).isEqualTo("Mon numéro est numéro masqué");

        var r3 = botService.sanitizeText("Contacte moi sur +221 76-456-78-90 ou 00221 70.111.22.33");
        assertThat(r3.masked()).isTrue();
        assertThat(r3.sanitizedText()).isEqualTo("Contacte moi sur numéro masqué ou numéro masqué");

        var r4 = botService.sanitizeText("7 7 1 2 3 4 5 6 7");
        assertThat(r4.masked()).isTrue();
        assertThat(r4.sanitizedText()).isEqualTo("numéro masqué");

        var r5 = botService.sanitizeText("7️⃣7️⃣ 1️⃣2️⃣3️⃣ 4️⃣5️⃣ 6️⃣7️⃣");
        assertThat(r5.masked()).isTrue();
        assertThat(r5.sanitizedText()).isEqualTo("numéro masqué");
    }

    @Test
    @DisplayName("Masque aussi les liens WhatsApp/Telegram et emails dans le chat")
    void masksLinksAndEmails() {
        var r1 = botService.sanitizeText("Écris moi sur https://wa.me/221771234567");
        assertThat(r1.masked()).isTrue();
        assertThat(r1.sanitizedText()).isEqualTo("Écris moi sur numéro masqué");

        var r2 = botService.sanitizeText("Mon mail: vendeur.test@gmail.com");
        assertThat(r2.masked()).isTrue();
        assertThat(r2.sanitizedText()).isEqualTo("Mon mail: numéro masqué");
    }

    @Test
    @DisplayName("Ne masque pas les prix FCFA, tailles, années ni textes normaux")
    void preservesPricesSizesAndNormalText() {
        String msg1 = "Bonjour, l'article est disponible à 15 000 FCFA, pointure 42, collection 2026.";
        var r1 = botService.sanitizeText(msg1);
        assertThat(r1.masked()).isFalse();
        assertThat(r1.sanitizedText()).isEqualTo(msg1);

        String msg2 = "Je vous propose 12500 FCFA avec livraison à domicile.";
        var r2 = botService.sanitizeText(msg2);
        assertThat(r2.masked()).isFalse();
        assertThat(r2.sanitizedText()).isEqualTo(msg2);
    }
}
