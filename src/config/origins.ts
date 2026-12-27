const developmentOrigins =
   process.env.NODE_ENV === 'development'
      ? (process.env.DEV_TRUSTED_ORIGINS ?? '')
           .split(',')
           .map((value) => value.trim())
           .filter((value) => value !== '')
           .map((value) => {
              const url = new URL(value);
              if (
                 !['http:', 'https:'].includes(url.protocol) ||
                 url.origin !== value
              ) {
                 throw new Error(
                    'DEV_TRUSTED_ORIGINS requires exact HTTP(S) origins',
                 );
              }
              return url.origin;
           })
      : [];

export const trustedOrigins = [
   ...developmentOrigins,
   'http://localhost:3000',
   'http://localhost:3001',
   'http://localhost:3002',
   'http://localhost:3004',
   'http://localhost:4000',
   'http://localhost:8000',
   'https://registration.himtibinus.or.id',
   'https://dev-registration.himtibinus.or.id',
   'https://link.himtibinus.or.id',
   'https://dev-link.himtibinus.or.id',
   'https://api.himtibinus.or.id',
   'https://dev-api.himtibinus.or.id',
   'https://dev-admin.himtibinus.or.id',
   'https://admin.himtibinus.or.id',
   'https://api-tester.himtibinus.or.id',
   'https://dev-election.himtibinus.or.id',
   'https://election.himtibinus.or.id',
   'https://himtikit.himtibinus.or.id',
];
