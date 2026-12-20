// RSVP answers as guests and organizers see them. Keys match the API values.
export const STATUS_LABEL = { yes: 'Attending', maybe: 'Tentative', no: 'Not attending' };
export const STATUS_ORDER = ['yes', 'maybe', 'no'];

// RSVP form texts used when the organizer leaves "Form heading" or "Button text" blank
export const RSVP_HEADING = 'Confirm your attendance';
export const RSVP_BUTTON = 'Confirm attendance';
// Message box texts used when the organizer leaves "Message box label" or "Message box hint" blank
export const NOTE_LABEL = 'Message to the organizer';
export const NOTE_PLACEHOLDER = 'Dietary requirements, accessibility needs, or questions';

export const additionalGuests = n => (n === 1 ? '1 additional guest' : `${n} additional guests`);

// Mobile number: digits with optional +, spaces, dashes, dots or brackets, at least 7 digits (same rule as the backend)
// (Browsers read `pattern` with the "v" flag, so ( ) . - are escaped inside the brackets.)
export const PHONE_PATTERN = String.raw`\s*\+?[\d\s\(\)\.\-]*(?:\d[\s\(\)\.\-]*){7,}`;
export const PHONE_HINT = 'Enter a mobile number with at least 7 digits, for example 0917 123 4567';
