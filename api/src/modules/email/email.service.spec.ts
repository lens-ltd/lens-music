import { EmailService } from './email.service';

describe('EmailService', () => {
  const env = { ...process.env };
  let body: { from: string; reply_to: string; html: string };

  beforeEach(() => {
    process.env.RESEND_API_KEY = 're_test';
    process.env.RESEND_FROM_EMAIL = 'Lens Music <no-reply@music.lens.rw>';
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      body = JSON.parse(String(init?.body));
      return new Response('{}', { status: 200 });
    });
  });

  afterEach(() => {
    process.env = { ...env };
    jest.restoreAllMocks();
  });

  it('sends replies to the Lens Music address and names it as the contact', async () => {
    await new EmailService().sendWelcomeEmail({ to: 'artist@example.com', name: 'Imena' });

    expect(body.from).toBe('Lens Music <no-reply@music.lens.rw>');
    expect(body.reply_to).toBe('music@lens.rw');
    expect(body.html).toContain('please contact music@lens.rw');
  });
});
