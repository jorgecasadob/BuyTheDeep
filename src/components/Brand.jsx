/**
 * Shared brand and home navigation
 *
 * Renders the original app icon and wordmark. In the authenticated header it also acts as a home
 * button.
 */

const logoUrl = import.meta.env.BASE_URL + 'buy-the-deep-icon.png'

export default function Brand({ auth = false, onHome, homeLabel }) {
  const interactive = !auth && typeof onHome === 'function'
  const Root = interactive ? 'button' : 'div'
  const Heading = auth ? 'h1' : 'span'
  const Wordmark = interactive ? 'span' : 'div'
  // A short release pulse keeps fast taps and keyboard activation visible.
  function activateHome(event) {
    const mark = event.currentTarget.querySelector('img')
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      mark.animate?.(
        [
          { transform: 'scale(.88)' },
          { transform: 'scale(1.04)', offset: 0.65 },
          { transform: 'scale(1)' },
        ],
        { duration: 260, easing: 'ease-out' },
      )
    }
    onHome()
  }
  const navigationProps = interactive
    ? { type: 'button', onClick: activateHome, 'aria-label': homeLabel }
    : {}
  return (
    <Root
      {...navigationProps}
      className={
        auth
          ? 'flex flex-col items-center gap-4 text-center'
          : 'flex min-w-0 items-center gap-3 text-left rounded-xl' +
            (interactive ? ' brand-home cursor-pointer' : '')
      }
    >
      <img
        className={'brand-mark shrink-0 ' + (auth ? 'size-24 sm:size-28' : 'size-14 sm:size-16')}
        src={logoUrl}
        alt=""
        width="512"
        height="512"
        draggable={false}
      />
      <Wordmark className="min-w-0">
        <Heading
          className={
            auth
              ? 'text-3xl font-black leading-none tracking-tighter min-[380px]:text-4xl sm:text-5xl'
              : 'block text-xl font-black leading-none tracking-tighter sm:text-2xl lg:text-3xl'
          }
        >
          BUY THE <span className="text-brand-emerald">DEEP.</span>
        </Heading>
        <span
          className={
            'block mt-2 text-brand-gold-soft ' +
            (auth
              ? 'text-xs font-medium tracking-[0.18em]'
              : 'text-[10px] font-medium tracking-[0.11em] sm:text-xs sm:tracking-[0.16em]')
          }
        >
          BY CARONI TRADING
        </span>
      </Wordmark>
    </Root>
  )
}
