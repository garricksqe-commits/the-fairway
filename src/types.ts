export type Screen = 'booking' | 'manage-players' | 'add-player' | 'edit-player' | 'future-bookings';

export interface Player {
  id: string;
  name: string;
  mobile?: string;
  avatar?: string;
  initials: string;
}

export interface BookingState {
  date: string;
  dateISO: string;       // ISO date string e.g. "2026-04-15", used for API submission
  startTime: string;
  endTime: string;
  tee: 'Tee 1' | 'Tee 10' | 'Both';
  players: Player[];
}

export type SubmitStatus = 'idle' | 'loading' | 'success' | 'error';

export interface FutureBooking {
  date: string;
  triggerDate: string;
  fromTime: string;
  toTime: string;
  tee: string;
  player1: string;
  player2: string;
  player3: string;
  player4: string;
  status: string;
  teeTimeBooked: string;
  notes: string;
}
