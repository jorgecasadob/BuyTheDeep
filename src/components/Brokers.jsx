import { useState } from 'react'
import { useLanguage } from '../lib/language-context.js'

// Country examples only. Recheck provider eligibility and register URLs before expanding.
const ib = [
  'Interactive Brokers',
  'https://www.interactivebrokers.com/en/accounts/open-account-country-list.php',
]
const directory = [
  {
    region: ['Latin America', 'América Latina'],
    countries: [
      {
        label: ['Argentina', 'Argentina'],
        firms: [['Balanz', 'https://balanz.com/abrir-cuenta/'], ib],
        register: [
          'CNV · Agentes',
          'https://www.argentina.gob.ar/cnv/proteccion-al-inversor/agentes',
        ],
      },
      {
        label: ['Brazil', 'Brasil'],
        firms: [ib, ['XP Investimentos', 'https://www.xpi.com.br/produtos/acoes/']],
        register: [
          'CVM · Participantes',
          'https://www.gov.br/pt-br/servicos/consultar-participantes-cvm',
        ],
      },
      {
        label: ['Chile', 'Chile'],
        firms: [
          ib,
          ['LarrainVial', 'https://chile.larrainvial.com/inversion-y-ahorro-con-expertos/'],
        ],
        register: [
          'CMF · Corredores de bolsa',
          'https://www.cmfchile.cl/cmf/principal/Entidades-Fiscalizadas/Mercado-de-Valores/Corredores-de-Bolsa/',
        ],
      },
      {
        label: ['Colombia', 'Colombia'],
        firms: [['Acciones & Valores · trii', 'https://trii.co/faq'], ib],
        register: [
          'Superfinanciera · Entidades vigiladas',
          'https://www.superfinanciera.gov.co/publicaciones/13067/industrias-supervisadasentidades-vigiladas-por-la-superintendencia-financiera-de-colombia-13067/',
        ],
      },
      {
        label: ['Ecuador', 'Ecuador'],
        firms: [ib, ['Metrovalores', 'https://www.metrovalores.com.ec/inversiones/']],
        register: [
          'Bolsa de Valores de Quito · Casas de valores',
          'https://www.bolsadequito.com/index.php/casas-de-valores',
        ],
      },
      {
        label: ['Mexico', 'México'],
        firms: [['GBM', 'https://gbm.com/trading/'], ib],
        register: [
          'CNBV · Entidades supervisadas',
          'https://www.cnbv.gob.mx/Paginas/PADR%C3%93N-DE-ENTIDADES-SUPERVISADAS.aspx',
        ],
      },
      {
        label: ['Venezuela', 'Venezuela'],
        firms: [['Fivenca Casa de Bolsa', 'https://fivenca.com/']],
        register: [
          'Bolsa de Valores de Caracas · Miembros',
          'https://www.bolsadecaracas.com/miembros-bvc/',
        ],
      },
    ],
  },
  {
    region: ['United States', 'Estados Unidos'],
    countries: [
      {
        label: ['United States', 'Estados Unidos'],
        firms: [
          ['eToro', 'https://www.etoro.com/en-us/trading/live-states/'],
          ['Fidelity', 'https://www.fidelity.com/investing/brokerage-account'],
          ib,
          [
            'Robinhood',
            'https://robinhood.com/us/en/support/articles/what-you-need-to-get-started/',
          ],
        ],
        register: ['FINRA · BrokerCheck', 'https://brokercheck.finra.org/'],
      },
    ],
  },
  {
    region: ['Europe', 'Europa'],
    countries: [
      {
        label: ['Spain', 'España'],
        firms: [
          ib,
          [
            'Trading 212',
            'https://helpcentre.trading212.com/hc/en-us/articles/12933782261917-What-are-the-supported-countries',
          ],
        ],
        register: [
          'CNMV · Entidades',
          'https://www.cnmv.es/portal/consultas/busquedaporentidad?lang=es',
        ],
      },
    ],
  },
  {
    region: ['Asia', 'Asia'],
    countries: [
      {
        label: ['Singapore', 'Singapur'],
        firms: [
          [
            'DBS Vickers',
            'https://www.dbs.com.sg/vickers/en/accounts/open-account/singapore-accounts',
          ],
          ib,
        ],
        register: ['MAS · Financial Institutions Directory', 'https://eservices.mas.gov.sg/fid/'],
      },
    ],
  },
]

export default function Brokers() {
  const { language } = useLanguage()
  const es = language === 'es',
    i = es ? 1 : 0
  const [country, choose] = useState('Argentina')
  const { firms, register } = directory
    .flatMap((group) => group.countries)
    .find((c) => c.label[0] === country)
  return (
    <article className="space-y-4 rounded-2xl border border-brand-line bg-brand-panel p-5">
      <h2 id="broker-finder" tabIndex={-1} className="font-bold text-xl">
        {es ? '¿Dónde puedo abrir una cuenta?' : 'Where can I open an account?'}
      </h2>
      <label className="block text-sm">
        {es ? 'País de residencia' : 'Country of residence'}
        <span className="relative mt-2 block">
          <select
            className="block w-full appearance-none rounded-xl border border-brand-line bg-brand-base py-3 pl-3 pr-11 text-base forced-colors:appearance-auto"
            value={country}
            onChange={(e) => choose(e.target.value)}
          >
            {directory.map((group) => (
              <optgroup key={group.region[0]} label={group.region[i]}>
                {group.countries.map((c) => (
                  <option key={c.label[0]} value={c.label[0]}>
                    {c.label[i]}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 forced-colors:hidden"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m3 5.5 5 5 5-5" />
          </svg>
        </span>
      </label>
      {country === 'Venezuela' && (
        <p className="text-sm text-brand-muted">
          {es
            ? 'Acciones locales de la Bolsa de Valores de Caracas. Confirma los requisitos de apertura con la casa de bolsa.'
            : 'Local shares on the Caracas Stock Exchange. Check account requirements with the broker.'}
        </p>
      )}
      <p className="text-sm text-neutral-300">
        {es
          ? 'Ejemplos por orden alfabético. Confirma los requisitos de residencia y la entidad que custodiará tus acciones. La disponibilidad puede cambiar.'
          : 'Examples in alphabetical order. Confirm residency requirements and who will hold your shares. Availability can change.'}
      </p>
      <div>
        {[...firms, register].map(([name, url], j) => (
          <a
            key={url}
            className="flex items-center justify-between gap-2 text-sm font-semibold border-t border-brand-line py-3 text-brand-emerald-soft"
            href={url}
            target="_blank"
            rel="noopener noreferrer"
          >
            <span>
              {j === firms.length && (
                <small className="block text-brand-muted">
                  {es ? 'Consulta el registro oficial' : 'Check the official register'}
                </small>
              )}
              {name}
            </span>
            ↗
          </a>
        ))}
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer font-semibold">
          {es ? 'Cómo comparar brókeres' : 'How to compare brokers'}
        </summary>
        <p className="mt-2 leading-relaxed">
          {es
            ? 'Compara el coste de una misma compra, cambio de moneda, custodia, retiros y traspasos. Verifica la razón social y los permisos con el regulador correspondiente, especialmente si la entidad es extranjera. Comprueba si compras acciones o derivados.'
            : 'Compare the cost of the same purchase, currency conversion, custody, withdrawals and transfers. Verify the legal entity and permissions with its regulator, especially for overseas providers. Check whether you are buying shares or derivatives.'}
        </p>
      </details>
    </article>
  )
}
