import React from 'react';
import { Text } from 'react-native';
import { Button, Card } from '../../../components';

interface DoctorRecordsFeedbackProps {
  message: string;
  loading: boolean;
  onRetry: () => void;
}

export function DoctorRecordsFeedback({
  message,
  loading,
  onRetry,
}: DoctorRecordsFeedbackProps) {
  return (
    <Card className="mb-3 border-med-error-border bg-med-error-bg">
      <Text
        className="text-sm font-bold text-med-error-badge-text mb-1"
        accessibilityRole="alert"
      >
        No se pudo completar la consulta
      </Text>
      <Text className="text-sm text-med-error-badge-text mb-2">{message}</Text>
      <Text className="text-xs text-med-error-badge-text mb-3">
        Los datos visibles pueden corresponder a una consulta anterior.
        Reintenta para actualizarlos.
      </Text>
      <Button
        text={loading ? 'Reintentando...' : 'Reintentar consulta'}
        variant="outline"
        loading={loading}
        disabled={loading}
        onPress={onRetry}
      />
    </Card>
  );
}
