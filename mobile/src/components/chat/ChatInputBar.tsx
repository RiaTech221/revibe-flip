/**
 * Barre de Saisie et Négociation du Chat ReVibe FliP Mobile
 * 
 * Zone inférieure du chat comportant le champ de texte, bouton d'envoi et bouton "Faire une offre" pour proposer un prix négocié.
 */

import React from 'react';
import { View, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { Send, Tag } from 'lucide-react-native';
import { colors } from '../../theme/colors';

interface ChatInputBarProps {
  inputText: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  onOpenOfferModal?: () => void;
  canMakeOffer?: boolean;
  disabled?: boolean;
}

export const ChatInputBar: React.FC<ChatInputBarProps> = ({
  inputText,
  onChangeText,
  onSend,
  onOpenOfferModal,
  canMakeOffer = true,
  disabled = false,
}) => {
  return (
    <View style={styles.inputContainer}>
      {canMakeOffer && onOpenOfferModal && (
        <TouchableOpacity
          style={[styles.offerIconBtn, disabled && styles.sendBtnDisabled]}
          onPress={onOpenOfferModal}
          disabled={disabled}
          accessibilityLabel="Proposer un prix"
        >
          <Tag size={20} color={colors.primary} />
        </TouchableOpacity>
      )}

      <TextInput
        style={styles.input}
        placeholder={disabled ? 'Messagerie temporairement indisponible...' : 'Écrivez un message...'}
        placeholderTextColor={colors.textSecondary}
        value={inputText}
        onChangeText={onChangeText}
        editable={!disabled}
        multiline
      />

      <TouchableOpacity
        style={[
          styles.sendBtn,
          (disabled || !inputText.trim()) && styles.sendBtnDisabled,
        ]}
        onPress={onSend}
        disabled={disabled || !inputText.trim()}
      >
        <Send size={18} color="#ffffff" />
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 8,
  },
  offerIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    backgroundColor: colors.background,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 15,
    maxHeight: 100,
    color: colors.textPrimary,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    backgroundColor: colors.textSecondary,
    opacity: 0.5,
  },
});

export default ChatInputBar;
