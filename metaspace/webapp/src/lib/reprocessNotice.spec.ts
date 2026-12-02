import { mount } from '@vue/test-utils'
import { defineComponent, VNode } from 'vue'
import { ElMessageBox } from './element-plus'
import { confirmReprocess, fetchReprocessNotice } from './reprocessNotice'
import { initMockGraphqlClient } from '../tests/utils/mockGraphqlClient'

// Copied from the Phase H spec, character for character.
const NOTICE_TEXT =
  'This dataset was last annotated before a major update of the METASPACE engine. Reprocessing it can slightly ' +
  'change its results, for example which annotations pass an FDR threshold, and the current results will be replaced.'
const READ_MORE = 'Read more about what changed.'
const REASON =
  'The changes to the analysis options require the dataset to be reprocessed. ' +
  'This dataset will be unavailable until reprocessing has completed. Do you wish to continue?'
const DOCS_URL = 'https://docs.example.org/engine-update'

/** Renders the message a confirm() call received, so its text and link can be read as a user sees them. */
const renderMessage = (message: VNode) => mount(defineComponent({ render: () => message }))

describe('confirmReprocess', () => {
  let confirmSpy: any

  afterEach(() => confirmSpy?.mockRestore())

  it('resolves true without a dialog when there is neither a notice nor a reason', async () => {
    confirmSpy = vi.spyOn(ElMessageBox, 'confirm')
    expect(await confirmReprocess({})).toBe(true)
    expect(await confirmReprocess({ notice: null })).toBe(true)
    expect(confirmSpy).not.toHaveBeenCalled()
  })

  it('with only a reason shows the existing "Reprocessing required" dialog unchanged', async () => {
    confirmSpy = vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm' as any)
    expect(await confirmReprocess({ reason: REASON, notice: null })).toBe(true)
    expect(confirmSpy).toHaveBeenCalledTimes(1)
    expect(confirmSpy).toHaveBeenCalledWith(REASON, 'Reprocessing required', {
      type: 'warning',
      confirmButtonText: 'Continue',
      cancelButtonText: 'Cancel',
      closeOnHashChange: false,
    })
  })

  it('with a notice shows "Results may change" with the text, the Read more link and Reprocess / Cancel', async () => {
    confirmSpy = vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm' as any)
    expect(await confirmReprocess({ notice: { docsUrl: DOCS_URL } })).toBe(true)
    expect(confirmSpy).toHaveBeenCalledTimes(1)
    const [message, title, options] = confirmSpy.mock.calls[0]
    expect(title).toBe('Results may change')
    expect(options).toEqual(expect.objectContaining({ confirmButtonText: 'Reprocess', cancelButtonText: 'Cancel' }))
    expect(options.dangerouslyUseHTMLString).toBeFalsy()
    expect(options.closeOnHashChange).toBe(false)
    const rendered = renderMessage(message)
    const paragraphs = rendered.findAll('p')
    expect(paragraphs.map((p) => p.text())).toEqual([`${NOTICE_TEXT} ${READ_MORE}`])
    const link = rendered.find('a')
    expect(link.text()).toBe('Read more')
    expect(link.attributes()).toEqual(
      expect.objectContaining({ href: DOCS_URL, target: '_blank', rel: 'noopener noreferrer' })
    )
  })

  it.each([
    ['null', null],
    ['empty', ''],
    ['javascript:', 'javascript:alert(1)'],
    ['not a URL', 'docs/engine-update'],
  ])('with a notice whose docsUrl is %s shows the text without the Read more sentence', async (_, docsUrl) => {
    confirmSpy = vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm' as any)
    expect(await confirmReprocess({ notice: { docsUrl } })).toBe(true)
    const [message, title] = confirmSpy.mock.calls[0]
    expect(title).toBe('Results may change')
    const rendered = renderMessage(message)
    expect(rendered.findAll('p').map((p) => p.text())).toEqual([NOTICE_TEXT])
    expect(rendered.find('a').exists()).toBe(false)
  })

  it('with a notice and a reason shows one dialog: the reason first, then the notice', async () => {
    confirmSpy = vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm' as any)
    expect(await confirmReprocess({ notice: { docsUrl: DOCS_URL }, reason: REASON })).toBe(true)
    expect(confirmSpy).toHaveBeenCalledTimes(1)
    const [message, title, options] = confirmSpy.mock.calls[0]
    expect(title).toBe('Results may change')
    expect(options).toEqual(expect.objectContaining({ confirmButtonText: 'Reprocess', cancelButtonText: 'Cancel' }))
    expect(
      renderMessage(message)
        .findAll('p')
        .map((p) => p.text())
    ).toEqual([REASON, `${NOTICE_TEXT} ${READ_MORE}`])
  })

  // Element Plus rejects with 'cancel' for Cancel, Esc, the close icon and a click outside ('close' only with
  // distinguishCancelAndClose); both are covered.
  it.each(['cancel', 'close'])('resolves false when the dialog is dismissed with %s', async (action) => {
    confirmSpy = vi.spyOn(ElMessageBox, 'confirm').mockRejectedValue(action)
    expect(await confirmReprocess({ notice: { docsUrl: DOCS_URL } })).toBe(false)
    expect(await confirmReprocess({ notice: { docsUrl: DOCS_URL }, reason: REASON })).toBe(false)
    expect(await confirmReprocess({ reason: REASON })).toBe(false)
  })

  // Element Plus closes a message box on `hashchange` by default and then never settles its promise, which would
  // leave the double-click guard set for good; every dialog must opt out. This asserts the option for each variant; the
  // last describe of this block checks the behaviour with the real message box.
  it.each([
    ['notice', { notice: { docsUrl: DOCS_URL } }],
    ['notice with a reason', { notice: { docsUrl: DOCS_URL }, reason: REASON }],
    ['reason only', { reason: REASON }],
  ])('opens the %s dialog with closeOnHashChange: false', async (_, opts) => {
    confirmSpy = vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm' as any)
    await confirmReprocess(opts)
    expect(confirmSpy).toHaveBeenCalledTimes(1)
    expect(confirmSpy.mock.calls[0][2]).toEqual(expect.objectContaining({ closeOnHashChange: false }))
  })

  describe('while a dialog is open (double click)', () => {
    /** Makes each confirm() call wait for the test to answer it, like a dialog left open by the user. */
    const pendingDialogs = () => {
      const answers: { resolve: () => void; reject: (action: string) => void }[] = []
      confirmSpy = vi.spyOn(ElMessageBox, 'confirm').mockImplementation(
        () =>
          new Promise((resolve, reject) => {
            answers.push({ resolve: () => resolve('confirm' as any), reject })
          }) as any
      )
      return answers
    }
    const notice = { docsUrl: DOCS_URL }

    it.each([
      ['Reprocess', true],
      ['Cancel', false],
    ])(
      'opens one dialog: the first call gets the answer (%s), the overlapping one resolves false',
      async (_, answer) => {
        const answers = pendingDialogs()
        const first = confirmReprocess({ notice })
        const second = confirmReprocess({ notice, reason: REASON })
        expect(confirmSpy).toHaveBeenCalledTimes(1)
        expect(await second).toBe(false)
        if (answer) answers[0].resolve()
        else answers[0].reject('cancel')
        expect(await first).toBe(answer)
      }
    )

    it.each([
      ['Reprocess', (a: any) => a.resolve()],
      ['Cancel', (a: any) => a.reject('cancel')],
      ['dismissal', (a: any) => a.reject('close')],
    ])('opens a dialog again after the previous one closed by %s', async (_, close) => {
      const answers = pendingDialogs()
      const first = confirmReprocess({ reason: REASON })
      close(answers[0])
      await first
      const again = confirmReprocess({ notice })
      expect(confirmSpy).toHaveBeenCalledTimes(2)
      answers[1].resolve()
      expect(await again).toBe(true)
    })

    it('opens a dialog again after confirm() threw', async () => {
      confirmSpy = vi.spyOn(ElMessageBox, 'confirm').mockImplementationOnce(() => {
        throw new Error('broken')
      })
      expect(await confirmReprocess({ notice })).toBe(false)
      confirmSpy.mockResolvedValueOnce('confirm' as any)
      expect(await confirmReprocess({ notice })).toBe(true)
      expect(confirmSpy).toHaveBeenCalledTimes(2)
    })

    it('a call with neither notice nor reason still resolves true at once, as today', async () => {
      const answers = pendingDialogs()
      const first = confirmReprocess({ notice })
      expect(await confirmReprocess({})).toBe(true)
      expect(await confirmReprocess({ notice: null })).toBe(true)
      expect(confirmSpy).toHaveBeenCalledTimes(1)
      answers[0].reject('cancel')
      expect(await first).toBe(false)
    })
  })

  // Real message box, no spy. Kept last in this block: if the guard ever sticks (the dialog is closed without settling
  // its promise) the module flag stays set and every later confirm resolves false at once.
  describe('with the real message box, when the URL fragment changes while it is open', () => {
    const openBoxes = () => document.querySelectorAll('.el-message-box').length
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
    const clickCancel = () =>
      Array.from(document.querySelectorAll<HTMLButtonElement>('.el-message-box button'))
        .find((button) => button.textContent?.trim() === 'Cancel')
        ?.click()

    it.each([
      ['notice', { notice: { docsUrl: DOCS_URL } }],
      ['reason only', { reason: REASON }],
    ])(
      'the %s dialog stays open, a second call does not stack, and Cancel settles it',
      async (_, opts) => {
        const result = confirmReprocess(opts)
        await vi.waitFor(() => expect(openBoxes()).toBe(1))
        await wait(300) // observed: a hashchange fired right after the box appears does not close it, one fired after a short while does
        window.dispatchEvent(new HashChangeEvent('hashchange'))
        await wait(500) // the box is removed from the DOM well after the event when Element Plus closes it
        expect(openBoxes()).toBe(1)
        expect(await confirmReprocess(opts)).toBe(false)
        expect(openBoxes()).toBe(1)
        clickCancel()
        expect(await result).toBe(false)
        await vi.waitFor(() => expect(openBoxes()).toBe(0))
      },
      10000
    )
  })
})

describe('fetchReprocessNotice', () => {
  it("returns the dataset's notice from the server", async () => {
    const client = initMockGraphqlClient({
      Query: () => ({ dataset: () => ({ reprocessNotice: { docsUrl: DOCS_URL } }) }),
    })
    // Apollo adds __typename to the object
    expect(await fetchReprocessNotice(client, 'ds1')).toEqual(expect.objectContaining({ docsUrl: DOCS_URL }))
  })

  it('returns null for an unaffected dataset', async () => {
    const client = initMockGraphqlClient({ Query: () => ({ dataset: () => ({ reprocessNotice: null }) }) })
    expect(await fetchReprocessNotice(client, 'ds1')).toBeNull()
  })

  it('asks the server every time instead of reading the cache', async () => {
    const client = initMockGraphqlClient({ Query: () => ({ dataset: () => ({ reprocessNotice: null }) }) })
    const query = vi.spyOn(client, 'query')
    await fetchReprocessNotice(client, 'ds1')
    await fetchReprocessNotice(client, 'ds1')
    expect(query).toHaveBeenCalledTimes(2)
    query.mock.calls.forEach(([options]) => expect(options.fetchPolicy).toBe('network-only'))
  })
})
