import { Track } from "@/types/models/track.types";
import { useCallback, useMemo, useState } from "react";
import { UseFormGetValues } from "react-hook-form";
import {
  detailFields,
  FormField,
  FormValues,
  getTrackFieldValue,
  normalizeFormFieldValue,
  rightsFields,
  SaveState,
} from "./trackForm.helpers";

type UseTrackMetadataAutosaveParams = {
  track?: Track;
  trackId?: string;
  getValues: UseFormGetValues<FormValues>;
  getTrack: (arg: { id: string }) => unknown;
  updateTrack: (arg: {
    id: string;
    body: Partial<Record<FormField, string | number | boolean | null>>;
  }) => { unwrap: () => Promise<unknown> };
  onResetValidationResult: () => void;
  /** Called with the API's message, or with nothing when it gave none. */
  onError: (message?: string) => void;
};

const useTrackMetadataAutosave = ({
  track,
  trackId,
  getValues,
  getTrack,
  updateTrack,
  onResetValidationResult,
  onError,
}: UseTrackMetadataAutosaveParams) => {
  const [saveStates, setSaveStates] = useState<Record<FormField, SaveState>>(
    {} as Record<FormField, SaveState>,
  );

  const setFieldState = useCallback((field: FormField, state: SaveState) => {
    setSaveStates((prev) => ({ ...prev, [field]: state }));
  }, []);

  const persistFieldUpdate = useCallback(
    async (field: FormField, rawValue?: string | boolean) => {
      if (!trackId) return;

      const nextRawValue = rawValue ?? getValues(field);
      const nextValue = normalizeFormFieldValue(field, nextRawValue);
      const currentValue = getTrackFieldValue(track, field);

      if (nextValue === currentValue) {
        setFieldState(field, "idle");
        return;
      }

      setFieldState(field, "saving");
      onResetValidationResult();

      try {
        await updateTrack({
          id: trackId,
          body: { [field]: nextValue },
        }).unwrap();

        setFieldState(field, "saved");
        getTrack({ id: trackId });
      } catch (error) {
        setFieldState(field, "failed");
        onError((error as { data?: { message?: string } })?.data?.message);
      }
    },
    [
      getTrack,
      getValues,
      onError,
      onResetValidationResult,
      setFieldState,
      track,
      trackId,
      updateTrack,
    ],
  );

  // One state per section: saving wins over a failure, a failure over a save.
  const getSectionState = useCallback(
    (fields: FormField[]): SaveState | null => {
      const states = fields.map((field) => saveStates[field] || "idle");

      if (states.includes("saving")) return "saving";
      if (states.includes("failed")) return "failed";
      if (states.includes("saved")) return "saved";
      return null;
    },
    [saveStates],
  );

  const detailState = useMemo(
    () => getSectionState(detailFields),
    [getSectionState],
  );
  const rightsState = useMemo(
    () => getSectionState(rightsFields),
    [getSectionState],
  );

  return {
    detailState,
    persistFieldUpdate,
    rightsState,
  };
};

export default useTrackMetadataAutosave;
