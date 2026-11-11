import { useCallback, useEffect, useState } from "react";

import { useDraftSave, type DraftSave } from "@/hooks/useProfileSave";
import {
    profileStore,
    type Preferences,
    type StyleAssessmentRecord,
    type UserProfile,
} from "@/storage/profile";
import {
    settings,
    type StyleAssessment as LegacyAssessment,
} from "@/storage/settings";

interface LoadState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

function useLoad<T>(
  load: () => Promise<T>,
): LoadState<T> & { reload: () => void } {
  const [state, setState] = useState<LoadState<T>>({
    data: null,
    loading: true,
    error: null,
  });
  const [generation, setGeneration] = useState(0);
  const reload = useCallback(() => setGeneration((g) => g + 1), []);
  useEffect(() => {
    let cancelled = false;
    load()
      .then(
        (data) => !cancelled && setState({ data, loading: false, error: null }),
      )
      .catch(
        (err) =>
          !cancelled &&
          setState((previous) => ({
            data: previous.data,
            loading: false,
            error: err instanceof Error ? err.message : "Couldn’t load.",
          })),
      );
    return () => {
      cancelled = true;
    };
  }, [load, generation]);
  // A reload keeps showing the previous data until the new load lands.
  return { ...state, reload };
}

const loadProfile = () => profileStore.getUserProfile();
const loadPreferences = () => profileStore.getPreferences();
const loadAssessment = () => profileStore.getLatestAssessment();
const loadLegacyAssessment = () =>
  settings.getProfileSettings().then((s) => s.styleAssessment);

export function useUserProfile(): DraftSave<UserProfile> & {
  loading: boolean;
  loadError: string | null;
  reload: () => void;
} {
  const { data, loading, error, reload } = useLoad(loadProfile);
  const write = useCallback(
    (next: UserProfile, original: UserProfile | null) =>
      profileStore.saveUserProfile(next, original),
    [],
  );
  const draft = useDraftSave(data, write);
  return { ...draft, loading, loadError: error, reload };
}

export function usePreferences(): DraftSave<Preferences> & {
  loading: boolean;
  loadError: string | null;
  reload: () => void;
} {
  const { data, loading, error, reload } = useLoad(loadPreferences);
  const write = useCallback(
    (next: Preferences, original: Preferences | null) =>
      profileStore.savePreferences(next, original),
    [],
  );
  const draft = useDraftSave(data, write);
  return { ...draft, loading, loadError: error, reload };
}

export function useLatestAssessment(): LoadState<StyleAssessmentRecord | null> {
  return useLoad(loadAssessment);
}

export function useLegacyAssessment(): LoadState<LegacyAssessment | null> {
  return useLoad(loadLegacyAssessment);
}
