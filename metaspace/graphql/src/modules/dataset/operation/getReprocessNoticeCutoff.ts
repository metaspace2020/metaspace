import config from '../../../utils/config'
import logger from '../../../utils/logger'

// An instant needs a zone: without an offset the same string means different moments in different processes
const ISO_8601_WITH_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/i

const warnedValues = new Set<string>()

/**
 * Reads `config.reprocess_notice.cutoff`, the moment this environment switched to the upgraded engine.
 *
 * Unset (`null`, `undefined`, `''` or whitespace) means the notice is off. A value that is not an ISO 8601 timestamp
 * with a UTC offset also turns it off, and logs one warning per distinct value: the notice is advisory, so a typo in
 * the config file must not take the API down or make every dataset look affected.
 *
 * @returns The cutoff instant, or `null` when the notice is off.
 * @example
 *   // config.reprocess_notice.cutoff = '2026-12-01T09:00:00+01:00'
 *   getReprocessNoticeCutoff()?.toISOString() // '2026-12-01T08:00:00.000Z'
 */
export const getReprocessNoticeCutoff = (): Date | null => {
  const raw = config.reprocess_notice?.cutoff
  const value = typeof raw === 'string' ? raw.trim() : ''
  if (value === '') {
    return null
  }
  const cutoff = new Date(value)
  if (ISO_8601_WITH_OFFSET.test(value) && !isNaN(cutoff.getTime())) {
    return cutoff
  }
  if (!warnedValues.has(value)) {
    warnedValues.add(value)
    logger.warn(`Ignoring config reprocess_notice.cutoff ${JSON.stringify(value)}: expected an ISO 8601 timestamp `
      + 'with a UTC offset, e.g. "2026-12-01T09:00:00Z". The reprocess notice is off.')
  }
  return null
}

// Evaluated once at startup so that a misconfigured cutoff shows up in the boot log, not only on first use
getReprocessNoticeCutoff()
