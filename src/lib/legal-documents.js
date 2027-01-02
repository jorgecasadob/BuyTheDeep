/** STAGING QA ONLY — artificial acknowledgements; not legal text or approved documents. */
const fixture = (title, body) => ({ title, sections: [[title, body]] })
export const legalDocuments = {
  en: {
    review: null, // technical staging fixture, not removal of any production draft warnings
    close: 'Close', navigation: 'Staging test documents',
    privacy: fixture('TEST privacy acknowledgement', 'In this supervised test an email address and fictional profile are stored in the separate staging database. Do not enter real portfolios or reuse a production password. This is a technical test fixture, not an approved privacy policy.'),
    terms: fixture('TEST terms acknowledgement', 'Adult tester only. This is a non-binding test of registration, confirmation and reset. No trading, purchase or real subscription is offered.'),
    risk: fixture('TEST investment risk acknowledgement', 'The staging data is historical or simulated. Do not trade on it. The existing risk disclosure is used for testing acknowledgement storage.'),
    storage: fixture('TEST device storage notice', 'The separate staging origin uses browser storage for its own session and preferences. Sign out after testing.'),
  },
  es: {
    review: null,
    close: 'Cerrar', navigation: 'Documentos de prueba',
    privacy: fixture('PRUEBA de privacidad', 'En esta prueba supervisada se guarda el correo y un perfil ficticio en la base de pruebas aislada. No introduzcas carteras reales ni reutilices contraseñas de producción. No es una política de privacidad aprobada.'),
    terms: fixture('PRUEBA de condiciones', 'Solo mayores de edad. Prueba no vinculante de registro, confirmación y recuperación. Sin operaciones, compras ni suscripciones reales.'),
    risk: fixture('PRUEBA de aviso de riesgo', 'Datos históricos o simulados. No operes con ellos. El aviso existente se usa para comprobar el registro de aceptación.'),
    storage: fixture('PRUEBA de almacenamiento', 'El sitio de pruebas usa almacenamiento del navegador para su sesión y preferencias. Cierra sesión al terminar.'),
  },
}
