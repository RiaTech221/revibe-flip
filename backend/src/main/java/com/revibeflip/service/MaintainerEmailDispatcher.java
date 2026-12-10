package com.revibeflip.service;

/**
 * Abstraction d'envoi d'alertes par email pour le Mainteneur (via webhook HTTP ou relais SMTP/API).
 */
public interface MaintainerEmailDispatcher {

    record EmailDispatchResult(boolean sent, String detail) {}

    EmailDispatchResult sendEmail(String toEmail, String subject, String body, String webhookUrl);
}
