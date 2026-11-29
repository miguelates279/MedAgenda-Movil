import React from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AppModal } from "../../../components/AppModal";
import { ModalViewport } from "../../../components/ModalViewport";
import { Button } from "../../../components";
import { ClaySurface, ClayPressable } from "../../../components/ClaySurface";
import { tokens } from "../../../theme/tokens";
import type { DataPolicyDocument } from "../../../api/types";

export interface DataPolicyModalProps {
  visible: boolean;
  onClose: () => void;
  policy: DataPolicyDocument | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

export function DataPolicyModal({
  visible,
  onClose,
  policy,
  loading,
  error,
  onRetry,
}: DataPolicyModalProps) {
  return (
    <AppModal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <ModalViewport style={{ backgroundColor: tokens.colors.overlay }}>
        <View style={{ flex: 1, minHeight: 0, justifyContent: "flex-end" }}>
          <ClaySurface
            depth="dialog"
            className="bg-med-bg rounded-t-dialog"
            style={{
              height: tokens.layout.selectHeight,
              maxHeight: tokens.layout.full,
              minHeight: 0,
              flexShrink: 1,
            }}
          >
            <View className="flex-row justify-between items-center border-b border-med-border-light px-5 pt-5 pb-3">
              <View className="min-w-0 max-w-full flex-1 mr-2">
                <Text className="text-xs font-bold text-med-primary uppercase">
                  Privacidad
                </Text>
                <Text
                  className="text-lg font-bold text-med-text-main"
                  accessibilityRole="header"
                >
                  Tratamiento de datos personales
                </Text>
              </View>
              <ClayPressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Cerrar política de tratamiento de datos"
                style={{
                  minWidth: tokens.layout.touch,
                  minHeight: tokens.layout.touch,
                  alignItems: "center",
                  justifyContent: "center",
                }}
                className="min-h-touch max-w-full rounded-full bg-med-surface-muted active:bg-med-border-light"
              >
                <Ionicons
                  name="close"
                  size={tokens.iconSize[18]}
                  color={tokens.colors.textSoft}
                />
              </ClayPressable>
            </View>
            <ScrollView
              style={{ flex: 1, minHeight: 0 }}
              contentContainerStyle={{
                padding: tokens.spacing.md + tokens.spacing.xxs,
                paddingBottom: tokens.spacing.lg,
              }}
            >
              {loading ? (
                <View className="items-center gap-2 py-4">
                  <ActivityIndicator
                    size={tokens.indicator.sm}
                    color={tokens.colors.primary}
                  />
                  <Text className="text-sm text-med-text-muted text-center">
                    Cargando política vigente...
                  </Text>
                </View>
              ) : null}
              {error ? (
                <ClaySurface className="p-3 mb-4 bg-med-error-bg border border-med-error-border rounded-clay">
                  <Text
                    className="text-sm text-med-error-text mb-3"
                    accessibilityRole="alert"
                  >
                    {error}
                  </Text>
                  <Button
                    text="Reintentar política"
                    onPress={onRetry}
                    disabled={loading}
                    variant="outline"
                  />
                </ClaySurface>
              ) : null}
              {policy ? (
                <>
                  <Text className="text-base font-bold text-med-text-main mb-1">
                    {policy.title}
                  </Text>
                  <Text className="text-xs text-med-text-muted mb-4">
                    Versión {policy.version} · Publicada el{" "}
                    {policy.published_at}
                  </Text>
                  <View className="mb-4">
                    <Text className="text-sm font-bold text-med-text-main mb-1">
                      Responsable y contacto
                    </Text>
                    <Text className="text-sm text-med-text-muted leading-5">
                      {policy.responsible.name}
                    </Text>
                    {policy.responsible.contact_emails.map((email) => (
                      <Text
                        key={email}
                        selectable
                        className="min-w-0 max-w-full text-sm text-med-text-muted leading-5"
                      >
                        {email}
                      </Text>
                    ))}
                  </View>
                  {policy.sections.map((section, index) => (
                    <View key={index} className="mb-4">
                      <Text className="text-sm font-bold text-med-text-main mb-1">
                        {section.title}
                      </Text>
                      <Text className="text-sm text-med-text-muted leading-5">
                        {section.body}
                      </Text>
                    </View>
                  ))}
                </>
              ) : null}
              <Button text="Entendido" onPress={onClose} className="mt-2" />
            </ScrollView>
          </ClaySurface>
        </View>
      </ModalViewport>
    </AppModal>
  );
}

export default DataPolicyModal;
