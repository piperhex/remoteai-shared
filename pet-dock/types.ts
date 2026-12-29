export type PetDockState = 'disabled' | 'waitingForCodex' | 'waitingForPet'
  | 'active' | 'unavailable' | 'unsupported';

export interface PetDockStatus {
  enabled: boolean;
  showLabels: boolean;
  state: PetDockState;
}

export interface PetDockApi {
  subscribe?: (receive: (status: PetDockStatus) => void, unavailable: () => void) => () => void;
  load: () => Promise<PetDockStatus>;
  save: (enabled: boolean) => Promise<PetDockStatus>;
  saveLabels: (showLabels: boolean) => Promise<PetDockStatus>;
}
