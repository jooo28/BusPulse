import { z } from 'zod';
import { HttpError } from './errors.js';

const METRES_PER_SECOND_TO_KMH = 3.6;
const MAX_PLAUSIBLE_SPEED_KMH = 200;

export function parse(schema, input) {
  const result = schema.safeParse(input ?? {});
  if (result.success) return result.data;
  const details = result.error.issues.map((issue) => ({
    field: issue.path.join('.'),
    message: issue.message,
  }));
  const summary = details.map(({ field, message }) => (field ? `${field}: ${message}` : message)).join('; ');
  throw new HttpError(400, 'validation_error', summary, details);
}

// parseFloat would read "23abc" as 23; a coordinate must be a whole number string.
const numeric = z.union([
  z.number(),
  z.string().trim().regex(/^[+-]?\d+(\.\d+)?(e[+-]?\d+)?$/i, 'must be a number').transform(Number),
], { error: 'must be a number' });

const within = (min, max) => numeric.pipe(z.number().min(min).max(max));

/** Extra readings are best effort: a bad battery value must not lose a location. */
const optionalReading = (min, max) => within(min, max).optional().catch(undefined);

function parseRecordedAt({ time, timestamp }) {
  if (typeof time === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(time)) {
    const date = new Date(time);
    if (!Number.isNaN(date.getTime())) return date;
  }
  const epoch = Number(timestamp);
  if (Number.isFinite(epoch) && epoch > 1e9) {
    return new Date(epoch > 1e11 ? epoch : epoch * 1000);
  }
  return null;
}

const toKmh = (metresPerSecond) => {
  const kmh = metresPerSecond * METRES_PER_SECOND_TO_KMH;
  return kmh <= MAX_PLAUSIBLE_SPEED_KMH ? Math.round(kmh * 10) / 10 : null;
};

export const gpsSchema = z
  .preprocess(
    (input) => (input && input.lng === undefined ? { ...input, lng: input.lon } : input),
    z.object({
      lat: within(-90, 90),
      lng: within(-180, 180),
      bus: z.string().optional().catch(undefined),
      // GPSLogger's %SPD is metres per second; %SPD_KPH is km/h.
      speed: optionalReading(0, 1000),
      speed_kph: optionalReading(0, MAX_PLAUSIBLE_SPEED_KMH),
      dir: optionalReading(0, 360),
      acc: optionalReading(0, 100_000),
      batt: optionalReading(0, 100),
      time: z.unknown().optional(),
      timestamp: z.unknown().optional(),
    }),
  )
  .refine(({ lat, lng }) => lat !== 0 || lng !== 0, 'lat/lng 0,0 means the phone has no GPS fix yet')
  .transform((input) => ({
    bus: input.bus || undefined,
    lat: input.lat,
    lng: input.lng,
    speedKmh: input.speed_kph ?? (input.speed === undefined ? null : toKmh(input.speed)),
    heading: input.dir ?? null,
    accuracyM: input.acc ?? null,
    battery: input.batt ?? null,
    recordedAt: parseRecordedAt(input),
  }));

const slug = z
  .string()
  .trim()
  .regex(/^[a-z0-9][a-z0-9-]{1,39}$/, 'use 2-40 lowercase letters, numbers and dashes');
const name = z.string().trim().min(1, 'is required').max(80);
const optionalName = (max) =>
  z.string().trim().max(max).nullish().transform((value) => value || null);

const stopSchema = z
  .object({
    // Kept from an earlier answer, so an edited stop stays the same stop.
    id: z.number().int().positive().nullish(),
    name,
    nameBn: optionalName(80),
    lat: within(-90, 90).nullish().transform((value) => value ?? null),
    lng: within(-180, 180).nullish().transform((value) => value ?? null),
  })
  .refine((stop) => (stop.lat === null) === (stop.lng === null), 'give both latitude and longitude, or neither');

const routeFields = {
  name,
  nameBn: optionalName(80),
  origin: name,
  destination: name,
  stops: z.array(stopSchema).max(60).default([]),
};
export const routeUpdateSchema = z.object(routeFields);
export const routeCreateSchema = z.object({ id: slug, ...routeFields });

const busFields = {
  name,
  plate: optionalName(40),
  aliases: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  routeId: optionalName(40),
  trackingEnabled: z.boolean().default(true),
};
export const busUpdateSchema = z.object(busFields);
export const busCreateSchema = z.object({ id: slug, ...busFields });

export const loginSchema = z.object({
  username: z.string().min(1).max(200),
  password: z.string().min(1).max(500),
});

export const activityQuerySchema = z.object({ minutes: z.coerce.number().int().min(10).max(180).default(60) });

export const historyQuerySchema = z.object({
  minutes: z.coerce.number().int().min(1).max(1440).default(120),
});
export const placeQuerySchema = z.object({ lang: z.enum(['en', 'bn']).default('en') });
