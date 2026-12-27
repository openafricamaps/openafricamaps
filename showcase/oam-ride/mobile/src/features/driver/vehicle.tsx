import type { DriverProfile, Vehicle } from '@contract';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/design/button';
import { Notice, SkeletonRows } from '@/design/feedback';
import { ApiError, messageOf } from '@/lib/api';
import { keys, queries, useDriverProfile } from '@/lib/queries';
import { api } from '@/state/session';
import { VehicleFields } from '../auth/forms';
import { goBack, Screen } from '../shared/screen';

export function VehicleScreen() {
  const { data, isError, error, refetch } = useDriverProfile();
  if (data) return <Edit profile={data} />;
  return (
    <Screen title="Mon véhicule">
      {isError ? (
        <Notice tone="danger" action={{ label: 'Réessayer', onPress: () => void refetch() }}>
          {messageOf(error)}
        </Notice>
      ) : (
        <SkeletonRows />
      )}
    </Screen>
  );
}

function Edit({ profile }: { profile: DriverProfile }) {
  const [vehicle, setVehicle] = useState<Vehicle>(profile.vehicle);
  const save = useMutation({
    mutationFn: () => api.put<DriverProfile>('/driver/vehicle', vehicle),
    onSuccess: (next) => {
      queries.setQueryData(keys.driver, next);
      goBack();
    },
  });
  const field = save.error instanceof ApiError ? save.error.field : undefined;
  const changed = (['kind', 'model', 'color', 'plate'] as const).some((key) => vehicle[key] !== profile.vehicle[key]);
  return (
    <Screen
      title="Mon véhicule"
      footer={
        <>
          {save.isError && !field && <Notice tone="danger">{messageOf(save.error)}</Notice>}
          <Button
            label="Envoyer au central"
            disabled={!changed && profile.review !== 'rejected'}
            busy={save.isPending}
            onPress={() => save.mutate()}
          />
        </>
      }
    >
      <Notice>
        {profile.review === 'approved'
          ? 'Un changement repasse par le central. Vous ne serez plus appelé avant sa réponse.'
          : 'Le central regardera votre dossier avec ces informations.'}
      </Notice>
      <VehicleFields
        value={vehicle}
        onChange={setVehicle}
        under={(name) => (field === name ? messageOf(save.error) : null)}
      />
    </Screen>
  );
}
