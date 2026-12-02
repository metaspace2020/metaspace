import { h, VNode } from 'vue'
import { ApolloClient } from '@apollo/client/core'
import { ElMessageBox } from './element-plus'
import { datasetReprocessNoticeQuery } from '../api/dataset'

/** The server's notice for a dataset whose current results were produced before the engine update. */
export interface ReprocessNotice {
  docsUrl: string | null
}

/** Options for {@link confirmReprocess}. */
export interface ConfirmReprocessOptions {
  /** The dataset's notice, null or absent when the dataset is not affected. */
  notice?: ReprocessNotice | null
  /** The entry point's existing "Reprocessing required … Do you wish to continue?" text, if it asks one. */
  reason?: string
}

const NOTICE_TITLE = 'Results may change'
const NOTICE_TEXT =
  'This dataset was last annotated before a major update of the METASPACE engine. Reprocessing it can slightly ' +
  'change its results, for example which annotations pass an FDR threshold, and the current results will be replaced.'

/** Returns the URL when it is an absolute http(s) URL, otherwise null, so no link is rendered without a safe target. */
const safeDocsUrl = (docsUrl: string | null): string | null => {
  if (!docsUrl) return null
  try {
    const { protocol } = new URL(docsUrl)
    return protocol === 'http:' || protocol === 'https:' ? docsUrl : null
  } catch {
    return null
  }
}

/** Builds the dialog body as VNodes: the reason paragraph (if any), then the notice with its "Read more" link. */
const noticeMessage = (notice: ReprocessNotice, reason?: string): VNode => {
  const url = safeDocsUrl(notice.docsUrl)
  const readMore = url
    ? [' ', h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, 'Read more'), ' about what changed.']
    : []
  return h('div', [reason ? h('p', { style: 'margin-bottom: 8px' }, reason) : null, h('p', [NOTICE_TEXT, ...readMore])])
}

/** True while one of this helper's dialogs is open, so a second click cannot stack another dialog on top. */
let dialogOpen = false

/**
 * Shows a confirm dialog; resolves false when it is cancelled or dismissed (Esc, close icon, click outside), and
 * at once, without a dialog, while another one is open. Every dialog opens with `closeOnHashChange: false`: Element
 * Plus would otherwise close it on a URL-fragment change without settling the promise, and `dialogOpen` would stay set.
 */
const confirmed = async (
  message: Parameters<typeof ElMessageBox.confirm>[0],
  title: string,
  options: Parameters<typeof ElMessageBox.confirm>[2]
): Promise<boolean> => {
  if (dialogOpen) return false
  dialogOpen = true
  try {
    await ElMessageBox.confirm(message, title, { ...options, closeOnHashChange: false })
    return true
  } catch {
    return false
  } finally {
    dialogOpen = false
  }
}

/**
 * Asks the user to confirm a re-annotation. Resolves true when the user confirms.
 *
 * With a notice it shows "Results may change" with the notice text, the "Read more" link (new tab) and the buttons
 * Reprocess / Cancel; a `reason` is shown first in the same dialog. With only a `reason` it shows the existing
 * "Reprocessing required" dialog unchanged. With neither it resolves true without a dialog.
 */
export function confirmReprocess(opts: ConfirmReprocessOptions): Promise<boolean> {
  const { notice, reason } = opts
  if (notice) {
    return confirmed(noticeMessage(notice, reason), NOTICE_TITLE, {
      type: 'warning',
      confirmButtonText: 'Reprocess',
      cancelButtonText: 'Cancel',
    })
  }
  if (reason) {
    return confirmed(reason, 'Reprocessing required', {
      type: 'warning',
      confirmButtonText: 'Continue',
      cancelButtonText: 'Cancel',
    })
  }
  return Promise.resolve(true)
}

interface DatasetReprocessNoticeResult {
  dataset: { id: string; reprocessNotice: ReprocessNotice | null } | null
}

/**
 * Asks the server for the dataset's notice at the moment the user acts (never from the cache), so a dataset that
 * was reprocessed after the update no longer shows it.
 */
export async function fetchReprocessNotice(
  apolloClient: ApolloClient<unknown>,
  datasetId: string
): Promise<ReprocessNotice | null> {
  const { data } = await apolloClient.query<DatasetReprocessNoticeResult>({
    query: datasetReprocessNoticeQuery,
    variables: { id: datasetId },
    fetchPolicy: 'network-only',
  })
  return data?.dataset?.reprocessNotice ?? null
}
