import { CONTACT_EMAIL } from '@/constants/contact.constants';

/** The Lens Music address as a link that opens the reader's mail app. */
const ContactEmail = () => (
  <a href={`mailto:${CONTACT_EMAIL}`} className="text-(--signal) underline-offset-2 hover:underline">
    {CONTACT_EMAIL}
  </a>
);

export default ContactEmail;
