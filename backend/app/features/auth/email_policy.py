"""Which email addresses may be used to register: disposable ("mail ảo") inboxes are refused.

Disposable services hand out throwaway addresses that need no sign-in, so anyone can create unlimited
accounts and a verification link proves nothing. The built-in list covers the best-known services; an
operator can add more through the EXTRA_BLOCKED_EMAIL_DOMAINS setting (comma separated) without a deploy
of new code. A domain is blocked when it equals a listed domain or is a subdomain of one.
"""

DISPOSABLE_DOMAINS = frozenset("""
mailinator.com mailinator.net mailinator.org mailinator2.com notmailinator.com mailinater.com reallymymail.com
guerrillamail.com guerrillamail.net guerrillamail.org guerrillamail.biz guerrillamail.de guerrillamail.info guerrillamailblock.com
sharklasers.com grr.la pokemail.net spam4.me
10minutemail.com 10minutemail.net 10minutemail.org 10minutemail.co.uk 20minutemail.com 30minutemail.com 10mail.org
tempmail.com temp-mail.org temp-mail.io temp-mail.ru temp-mail.com tempmail.net tempmail.dev tempmail.email tempmail.us.com
tempmailo.com tempmailaddress.com tempail.com tempinbox.com tempr.email temporary-mail.net tempemail.net tempemail.co tempemail.com
tempm.com tmpmail.net tmpmail.org tmpbox.net tmails.net tmail.ws mailtemp.info mail-temp.com email-temp.com emailtemporanea.net mailtemporal.org
throwawaymail.com throwaway.email trashmail.com trashmail.net trashmail.de trashmail.me trash-mail.com trash-mail.de mailmetrash.com
wegwerfmail.de wegwerfmail.net wegwerfmail.org
yopmail.com yopmail.net yopmail.fr cool.fr.nf jetable.org nospam.ze.tc nomail.xl.cx mega.zik.dj speed.1s.fr courriel.fr.nf moncourrier.fr.nf monemail.fr.nf monmail.fr.nf
getnada.com nada.email nada.ltd abyssmail.com maildrop.cc mailnesia.com mailcatch.com mailme.lv mailnull.com mailtothis.com mintemail.com
mohmal.com mohmal.in moakt.com moakt.cc moakt.ws
dispostable.com discard.email discardmail.com discardmail.de disposableemailaddresses.com disposable-email.ml dropmail.me
emailondeck.com email-fake.com emailfake.com fakeinbox.com fakemail.fr fakemail.net fakemailgenerator.com
burnermail.io spambox.us spamgourmet.com spamex.com spamfree24.org spam.la spamavert.com spambog.com spamherelots.com spaml.com spamthisplease.com
inboxbear.com inboxkitten.com inboxalias.com incognitomail.com incognitomail.org instantemailaddress.com anonbox.net anonymbox.com antispam24.de
armyspy.com cuvox.de dayrep.com einrot.com fleckens.hu gustr.com jourrapide.com rhyta.com superrito.com teleworm.us
33mail.com mytemp.email mt2015.com mailforspam.com sogetthis.com safetymail.info suremail.info thisisnotmyrealemail.com veryrealemail.com zippymail.info
binkmail.com bobmail.info chammy.info devnullmail.com letthemeatspam.com objectmail.com putthisinyourspamdatabase.com sendspamhere.com spamhereplease.com tradermail.info trbvm.com
1secmail.com 1secmail.org 1secmail.net esiix.com wwjmp.com xojxe.com yoggm.com kzccv.com qiott.com vjuum.com laafd.com txcct.com icznn.com ezztt.com dcctb.com rteet.com
mail.tm mailsac.com tafmail.com mailpoof.com emltmp.com smailpro.com gmailnator.com luxusmail.org fexpost.com fexbox.org fexbox.ru
""".split())


def email_domain(email: str) -> str:
    """The lower-case domain of an address, without surrounding spaces or a trailing dot."""
    return (email or "").strip().rpartition("@")[2].strip().rstrip(".").lower()


def parse_extra_domains(value: str) -> frozenset[str]:
    return frozenset(part.strip().lower().lstrip("@").rstrip(".") for part in (value or "").replace("\n", ",").split(",") if part.strip())


def is_disposable_email(email: str, extra_domains: str = "") -> bool:
    """True when the address belongs to a known disposable service (or a subdomain of one)."""
    domain = email_domain(email)
    if not domain:
        return False
    blocked = DISPOSABLE_DOMAINS | parse_extra_domains(extra_domains)
    labels = domain.split(".")
    return any(".".join(labels[i:]) in blocked for i in range(len(labels) - 1))
