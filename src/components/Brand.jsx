const logoUrl = import.meta.env.BASE_URL + 'buy-the-deep-icon.png'

export default function Brand({ auth = false }) {
  const Heading = auth ? 'h1' : 'p'
  return (
    <div className={auth ? 'flex flex-col items-center gap-4 text-center' : 'flex min-w-0 items-center gap-3'}>
      <img className={'brand-mark shrink-0 '+(auth?'size-24 sm:size-28':'size-14 sm:size-16')} src={logoUrl} alt="" width="512" height="512" draggable={false}/>
      <div className="min-w-0">
        <Heading className={auth ? 'text-3xl font-black leading-none tracking-tighter min-[380px]:text-4xl sm:text-5xl' : 'text-xl font-black leading-none tracking-tighter sm:text-2xl lg:text-3xl'}>
          BUY THE <span className="text-brand-emerald">DEEP.</span>
        </Heading>
        <p className={'mt-2 text-brand-gold-soft '+(auth?'text-xs font-medium tracking-[0.18em]':'text-[10px] font-medium tracking-[0.11em] sm:text-xs sm:tracking-[0.16em]')}>BY CARONI TRADING</p>
      </div>
    </div>
  )
}
