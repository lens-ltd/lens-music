import { LEGAL_UPDATED } from './legal.constants';
import ContactEmail from '@/components/text/ContactEmail';
import { CONTACT_EMAIL } from '@/constants/contact.constants';
import { Link } from 'react-router-dom';
import { LuArrowLeft } from 'react-icons/lu';
import PublicFooter from '@/components/layout/PublicFooter';
import PublicNavbar from '@/components/layout/PublicNavbar';

type LegalKind = 'privacy' | 'terms' | 'artist';
type LegalSection = { title: string; paragraphs: string[] };

const documents: Record<LegalKind, { title: string; sections: LegalSection[] }> = {
  privacy: {
    title: 'Politique de confidentialité',
    sections: [
      { title: '1. Introduction', paragraphs: [
        'Lens Music (« nous », « notre » ou « nos ») protège la confidentialité des personnes qui utilisent sa plateforme de distribution musicale. La présente politique explique les données que nous collectons, leur utilisation, leur partage et les choix dont vous disposez.',
        "En utilisant Lens Music, vous acceptez les pratiques décrites ci-dessous. Si vous n'acceptez pas cette politique, n'utilisez pas nos services.",
      ] },
      { title: '2. Informations collectées', paragraphs: [
        "Nous recueillons les informations que vous fournissez lors de la création et de la gestion de votre compte : nom, coordonnées, informations de paiement et de facturation, profil d'artiste ou de label, renseignements fiscaux nécessaires aux redevances et identifiants d'authentification.",
        'Nous traitons également les enregistrements, pochettes, paroles, crédits, métadonnées, contrats et autres contenus que vous nous confiez pour assurer la distribution. Des données techniques et d’usage peuvent être enregistrées, notamment l’adresse IP, le navigateur, l’appareil, les pages consultées, les actions effectuées et les journaux de sécurité.',
      ] },
      { title: '3. Utilisation de vos informations', paragraphs: [
        'Nous utilisons ces informations pour fournir et améliorer la distribution musicale, administrer les comptes, livrer les contenus aux plateformes, établir les relevés et paiements, répondre aux demandes, prévenir la fraude, faire respecter nos accords et respecter nos obligations légales.',
        'Nous pouvons vous envoyer des communications opérationnelles indispensables. Les communications commerciales facultatives comportent un moyen de désinscription.',
      ] },
      { title: '4. Partage et divulgation', paragraphs: [
        'Nous partageons les données nécessaires avec les plateformes de streaming et de téléchargement, nos prestataires de paiement, d’hébergement, d’analyse et d’assistance, ainsi qu’avec les organismes de gestion de droits lorsque cela est nécessaire à l’exécution du service.',
        'Nous pouvons divulguer des informations lorsque la loi, une décision de justice ou une autorité compétente l’exige, ou dans le cadre d’une fusion, acquisition ou cession d’actifs. Nos prestataires ne peuvent utiliser les données que pour les finalités convenues.',
      ] },
      { title: '5. Sécurité des données', paragraphs: [
        'Nous appliquons des mesures techniques et organisationnelles raisonnables pour limiter les accès non autorisés, la perte, l’altération ou la divulgation. Aucun système connecté à Internet ne peut toutefois garantir une sécurité absolue.',
        'Vous devez protéger vos identifiants et nous signaler rapidement toute utilisation non autorisée de votre compte.',
      ] },
      { title: '6. Vos droits et vos choix', paragraphs: [
        'Sous réserve de la loi applicable, vous pouvez demander l’accès, la rectification, la suppression ou la portabilité de vos données, vous opposer à certains traitements et retirer un consentement. Certaines informations peuvent être conservées pour respecter nos obligations contractuelles, comptables ou légales.',
        `Adressez vos demandes à ${CONTACT_EMAIL}. Nous pouvons vérifier votre identité avant d’y répondre.`,
      ] },
      { title: '7. Conservation des données', paragraphs: [
        'Nous conservons les informations pendant la durée nécessaire à la fourniture des services, au règlement des paiements, à la résolution des litiges et au respect des obligations légales. À l’issue de cette durée, elles sont supprimées ou anonymisées de manière raisonnable.',
      ] },
      { title: '8. Transferts internationaux', paragraphs: [
        'Nos partenaires et prestataires peuvent traiter des données en dehors du Rwanda. Lorsque la loi l’exige, nous utilisons des garanties appropriées afin de maintenir un niveau de protection adéquat.',
      ] },
      { title: '9. Protection des mineurs', paragraphs: [
        'Les services Lens Music ne sont pas destinés aux personnes de moins de 18 ans. Nous ne collectons pas sciemment leurs données personnelles. Contactez-nous si vous pensez qu’un mineur nous a transmis des informations.',
      ] },
      { title: '10. Modifications de cette politique', paragraphs: [
        'Nous pouvons mettre cette politique à jour. Les changements importants seront publiés sur cette page avec une nouvelle date de mise à jour. La poursuite de l’utilisation des services après leur entrée en vigueur vaut acceptation de la version révisée.',
      ] },
      { title: '11. Nous contacter', paragraphs: [
        'Pour toute question relative à cette politique ou à nos pratiques de protection des données, contactez Lens Music à Kigali, Rwanda.',
      ] },
    ],
  },
  terms: {
    title: "Conditions d'utilisation",
    sections: [
      { title: '1. Acceptation des conditions', paragraphs: [
        "Les présentes conditions constituent un accord juridiquement contraignant entre vous et Lens Music concernant l'accès à la plateforme et son utilisation. En utilisant nos services, vous acceptez ces conditions. Dans le cas contraire, vous ne devez pas utiliser Lens Music.",
      ] },
      { title: '2. Description du service', paragraphs: [
        'Lens Music fournit des outils de préparation, de distribution et de suivi de contenus musicaux auprès de plateformes tierces, ainsi que des fonctions de gestion des métadonnées, contributeurs, paroles, rapports et paiements. Les fonctionnalités peuvent évoluer.',
      ] },
      { title: '3. Inscription et admissibilité', paragraphs: [
        'Vous devez avoir au moins 18 ans, disposer de la capacité juridique nécessaire et fournir des renseignements exacts. Vous êtes responsable de la confidentialité de vos identifiants et de toutes les actions réalisées depuis votre compte.',
        'Nous pouvons suspendre ou fermer un compte en cas de violation, de risque de sécurité, de fraude ou lorsque la loi l’exige. Vous pouvez demander la fermeture de votre compte, sous réserve des obligations et paiements en cours.',
      ] },
      { title: '4. Contenus, droits et licences', paragraphs: [
        'Vous conservez la propriété de vos enregistrements, compositions, pochettes, paroles et métadonnées. Vous garantissez détenir tous les droits, autorisations et licences nécessaires à leur distribution.',
        'Vous accordez à Lens Music une licence non exclusive, mondiale et limitée à la durée du service afin d’héberger, reproduire, convertir, livrer, promouvoir et mettre à disposition vos contenus auprès des partenaires de distribution. Nous pouvons retirer un contenu qui viole la loi, les droits d’un tiers ou les règles d’une plateforme.',
      ] },
      { title: '5. Partage des revenus et paiements', paragraphs: [
        'Vous recevez 85 % des recettes nettes versées à Lens Music pour vos contenus et Lens Music conserve 15 %. Les recettes nettes excluent notamment les remboursements, rétrofacturations, retenues et frais imposés par des tiers.',
        'Les relevés et les paiements ne sont pas encore disponibles sur la plateforme. Nous vous préviendrons par e-mail avant leur lancement, en précisant le calendrier, les moyens de paiement et tout montant minimum. D’ici là, votre part des sommes reçues par Lens Music pour vos contenus est enregistrée et vous reste due.',
      ] },
      { title: '6. Comportements interdits', paragraphs: [
        'Il est interdit de distribuer des contenus illicites ou contrefaisants, de fournir de fausses métadonnées, de manipuler artificiellement les écoutes, de contourner la sécurité, d’interférer avec le service, d’utiliser un compte sans autorisation ou de tenter d’obtenir un accès non permis.',
      ] },
      { title: '7. Propriété intellectuelle de Lens Music', paragraphs: [
        'La plateforme, son logiciel, son identité visuelle et sa documentation appartiennent à Lens Music ou à ses concédants. Aucun droit ne vous est accordé en dehors de l’utilisation normale du service selon ces conditions.',
      ] },
      { title: '8. Services tiers', paragraphs: [
        'La distribution dépend de plateformes et prestataires tiers régis par leurs propres conditions. Lens Music ne contrôle pas leur disponibilité, leurs politiques éditoriales, leurs délais, leurs modifications ni leur décision d’accepter ou de retirer un contenu.',
      ] },
      { title: '9. Disponibilité et responsabilité', paragraphs: [
        'Le service est fourni selon sa disponibilité. Dans la mesure autorisée par la loi, Lens Music ne garantit pas un fonctionnement ininterrompu ni un niveau particulier d’écoutes ou de revenus.',
        'La responsabilité globale de Lens Music est limitée aux montants que nous avons effectivement reçus pour votre compte au cours des douze mois précédant la réclamation. Nous ne répondons pas des dommages indirects, pertes d’opportunité ou pertes de bénéfices, sauf interdiction légale.',
      ] },
      { title: '10. Indemnisation', paragraphs: [
        'Vous indemniserez Lens Music contre les réclamations et coûts raisonnables résultant de vos contenus, d’une violation de droits de tiers, de ces conditions ou de la loi, dans la mesure permise par le droit applicable.',
      ] },
      { title: '11. Droit applicable et litiges', paragraphs: [
        'Ces conditions sont régies par le droit rwandais. Les parties chercheront d’abord une solution amiable. À défaut, le litige sera soumis aux juridictions ou au mécanisme d’arbitrage compétent au Rwanda, selon les règles applicables.',
      ] },
      { title: '12. Modification des conditions', paragraphs: [
        'Nous pouvons modifier ces conditions. Les changements importants seront publiés avec une date de mise à jour. Votre utilisation du service après leur entrée en vigueur vaut acceptation de la nouvelle version.',
      ] },
      { title: '13. Résiliation', paragraphs: [
        'Chaque partie peut mettre fin à la relation conformément aux présentes conditions. Après résiliation, nous pouvons retirer les contenus des plateformes, traiter les paiements restant dus et conserver les données exigées par la loi. Les clauses qui, par leur nature, doivent survivre restent applicables.',
      ] },
      { title: '14. Dispositions générales', paragraphs: [
        'Ces conditions et les accords expressément incorporés constituent l’intégralité de l’accord. L’invalidité d’une clause n’affecte pas les autres. L’absence d’exercice d’un droit ne vaut pas renonciation. Vous ne pouvez céder l’accord sans notre consentement écrit ; Lens Music peut le céder dans le cadre de ses activités.',
      ] },
      { title: '15. Coordonnées', paragraphs: [
        'Pour toute question relative aux présentes conditions, contactez Lens Music à Kigali, Rwanda.',
      ] },
    ],
  },
  artist: {
    title: 'Accord artiste',
    sections: [
      { title: '1. Introduction', paragraphs: [
        'Le présent accord encadre la distribution par Lens Music des enregistrements et contenus associés que vous nous confiez. Il complète les Conditions d’utilisation et prend effet lorsque vous acceptez l’accord ou soumettez une sortie.',
      ] },
      { title: '2. Définitions', paragraphs: [
        'Les « Enregistrements » comprennent les enregistrements sonores, compositions et contenus audio transmis. Les « Métadonnées » comprennent notamment titres, noms d’artistes, pochettes, crédits et dates. Les « Partenaires de distribution » sont les plateformes auxquelles nous livrons. Les « Recettes nettes » sont les sommes reçues de ces partenaires après déduction des frais, remboursements et rétrofacturations. Le « Territoire » désigne le monde entier.',
      ] },
      { title: '3. Concession de droits', paragraphs: [
        'Vous accordez à Lens Music, pendant la durée de l’accord, une licence non exclusive et mondiale pour héberger, reproduire, convertir, distribuer, communiquer, promouvoir et retirer les Enregistrements auprès des partenaires. Lens Music peut utiliser les métadonnées et éléments promotionnels uniquement aux fins de distribution et d’exploitation autorisée.',
        'Vous conservez la propriété et tous les droits qui ne sont pas expressément concédés. Vous pouvez exploiter vos contenus par d’autres moyens, sous réserve de ne pas créer de conflits de livraison ou de droits.',
      ] },
      { title: '4. Déclarations et garanties de l’artiste', paragraphs: [
        'Vous garantissez être autorisé à conclure cet accord, détenir ou contrôler tous les droits requis, avoir obtenu les autorisations des artistes, auteurs, producteurs et autres ayants droit, et ne transmettre aucun contenu illicite, diffamatoire ou portant atteinte aux droits d’un tiers.',
        'Vous êtes responsable de l’exactitude des métadonnées et du règlement des sommes dues à vos collaborateurs, ayants droit, organismes de gestion et autorités fiscales.',
      ] },
      { title: '5. Revenus et redevances', paragraphs: [
        'Vous recevez 85 % des Recettes nettes ; Lens Music conserve 15 %. Les calculs reposent sur les rapports et paiements reçus des partenaires. Les corrections, remboursements, retenues et rétrofacturations peuvent être imputés aux périodes suivantes.',
        'Les relevés et les paiements ne sont pas encore disponibles sur la plateforme. Nous vous préviendrons par e-mail avant leur lancement, en précisant le calendrier, les moyens de paiement et tout montant minimum. D’ici là, votre part des sommes reçues est enregistrée et vous reste due. Vous êtes responsable de vos impôts et déclarations.',
      ] },
      { title: '6. Livraison et qualité des contenus', paragraphs: [
        'Vous devez fournir des fichiers conformes aux spécifications techniques, une pochette autorisée et des métadonnées complètes. Lens Music peut demander des corrections, refuser une soumission manifestement non conforme ou suspendre sa livraison pendant une vérification.',
        'Notre contrôle ne transfère pas à Lens Music la responsabilité de vos contenus et ne constitue pas une validation juridique de vos droits.',
      ] },
      { title: '7. Distribution', paragraphs: [
        'Lens Music choisit et gère ses partenaires de distribution. Les délais de livraison sont indicatifs et varient selon les partenaires. Chaque partenaire demeure libre d’accepter, de présenter, de monétiser ou de retirer un contenu conformément à ses règles.',
      ] },
      { title: '8. Statistiques et rapports', paragraphs: [
        'Nous préparons la mise à disposition des données reçues des partenaires, qui n’est pas encore ouverte. Ces données pourront être provisoires, retardées ou corrigées. Les rapports des partenaires et nos relevés comptables prévalent en cas d’écart raisonnablement vérifié.',
      ] },
      { title: '9. Retrait des contenus', paragraphs: [
        'Vous pouvez demander le retrait d’un contenu. Les partenaires peuvent nécessiter un délai pour l’exécuter. Lens Music peut retirer ou bloquer un contenu en cas de réclamation, de fraude présumée, de violation, d’exigence légale ou de non-respect des règles d’un partenaire.',
        'Le retrait n’efface pas les obligations nées avant sa prise d’effet et n’empêche pas le traitement ultérieur de rapports ou paiements antérieurs.',
      ] },
      { title: '10. Activités interdites', paragraphs: [
        'Sont notamment interdits la manipulation artificielle des écoutes, les fermes de clics, les doublons trompeurs, les fausses métadonnées, la distribution sans droits et toute tentative de contourner les règles ou algorithmes des plateformes.',
      ] },
      { title: '11. Résiliation', paragraphs: [
        'Vous pouvez résilier l’accord en demandant le retrait de vos contenus et la fermeture du compte. Lens Music peut le résilier ou le suspendre en cas de violation, de fraude, de risque juridique ou de non-respect répété des exigences de livraison.',
        'Après résiliation, les contenus sont retirés dans un délai raisonnable, les comptes sont rapprochés et les sommes admissibles restent payables. Les obligations relatives aux droits, garanties, indemnisations, paiements et responsabilités survivent lorsque leur nature l’exige.',
      ] },
      { title: '12. Indemnisation', paragraphs: [
        'Vous indemniserez Lens Music et ses partenaires contre les réclamations et coûts raisonnables découlant de vos contenus, d’une violation de vos garanties ou des droits d’un tiers, dans la mesure autorisée par la loi.',
      ] },
      { title: '13. Limitation de responsabilité', paragraphs: [
        'Dans la mesure autorisée, Lens Music n’est pas responsable des dommages indirects, pertes d’opportunité, décisions éditoriales des plateformes ou interruptions de tiers. Sa responsabilité globale est limitée aux montants effectivement reçus pour votre compte au cours des douze mois précédant la réclamation.',
      ] },
      { title: '14. Dispositions générales', paragraphs: [
        'Le présent accord, les Conditions d’utilisation et les politiques incorporées constituent l’intégralité de l’accord. Toute modification importante est communiquée avant son entrée en vigueur. L’accord est régi par le droit rwandais. L’invalidité d’une clause n’affecte pas les autres.',
        'Vous ne pouvez céder cet accord sans notre consentement écrit. Lens Music peut le céder dans le cadre d’une réorganisation, fusion, acquisition ou cession de ses activités.',
      ] },
      { title: '15. Coordonnées et acceptation', paragraphs: [
        'Pour toute question, contactez Lens Music à Kigali, Rwanda. En acceptant cet accord ou en soumettant une sortie, vous confirmez l’avoir lu, compris et accepté, et disposer du pouvoir nécessaire pour engager les titulaires de droits concernés.',
      ] },
    ],
  },
};

export default function FrenchLegalDocument({ kind }: { kind: LegalKind }) {
  const document = documents[kind];
  return (
    <main className="min-h-screen bg-(--paper) text-(--ink)">
      <PublicNavbar variant="landing" />
      <article className="mx-auto min-h-svh max-w-180 px-5 pt-[calc(64px+3rem)] pb-24 sm:px-8">
        <header className="mb-10">
          <Link to="/" className="mb-6 inline-flex items-center gap-2 type-body text-(--signal) link-sweep">
            <LuArrowLeft className="size-4" aria-hidden="true" />
            Retour à l’accueil
          </Link>
          <h1 className="type-display mb-4">{document.title}</h1>
          <p className="type-meta">
            Dernière mise à jour : {LEGAL_UPDATED.fr}
          </p>
        </header>

        <div className="type-body-lg [&_strong]:font-normal">
          {document.sections.map((section) => (
            <section className="mb-10" key={section.title}>
              <h2 className="type-h2 mb-4">{section.title}</h2>
              {section.paragraphs.map((paragraph) => (
                <p className="mb-4 leading-relaxed" key={paragraph}>{paragraph}</p>
              ))}
            </section>
          ))}
          <section className="mb-10 rounded-(--radius-card) bg-(--surface) p-6">
            <p className="mb-2"><strong>Lens Music</strong></p>
            <p className="mb-2">E-mail : <ContactEmail /></p>
            <p>Kigali, Rwanda</p>
          </section>
        </div>
      </article>
      <PublicFooter />
    </main>
  );
}

