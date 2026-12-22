'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import ProfileSettings, { type ProfileField } from './ProfileSettings';
import NotifySettings from './NotifySettings';
import VerificationCard from './VerificationCard';
import AgentBadgePanel from './AgentBadgePanel';
import AgentCardPanel from './AgentCardPanel';
import { useT } from './LangProvider';
import GooglePreview from './GooglePreview';
import { agentSnippet } from '@/lib/snippet';
import { agencyRoleOf, roleLabel } from '@/lib/teamRoles';
import type { Profile } from '@/lib/types';

/**
 * Сторінка /profile — одна для всіх: той самий каркас, ті самі рядки й той самий порядок.
 * Ріелтору (і власнику агенції, і забудовнику) додаються лише поля публічної сторінки агента
 * (Viber, Telegram, досвід, «About») і перевірка з бейджем — решта однакова.
 */
export default function ProfilePage({ user, author }: { user: Profile; author?: { slug: string; role: string } }) {
  const t = useT();
  const router = useRouter();
  const [me, setMe] = useState(user);
  const agent = user.role === 'agent';

  const roleLine = !agent
    ? t('Buyer account')
    : user.agencyId
      ? [t(roleLabel(agencyRoleOf(user))), user.agency].filter(Boolean).join(' · ')
      : t('Independent agent');

  const fields: ProfileField[] = [
    { name: 'name', label: t('Name'), value: me.name,
      hint: t(agent ? 'Shown on your listings and agent page.' : 'Agents see this name when you send an enquiry.') },
    { name: 'phone', label: t('Phone'), value: me.phone, type: 'tel',
      hint: agent ? undefined : t('Agents use it to reply to your enquiries.') },
    { name: 'whatsapp', label: 'WhatsApp', value: me.whatsapp, type: 'tel',
      hint: t(agent ? 'Buyers message you from the listing page.' : 'Agents answer faster when they can message you.') },
    ...(agent ? [
      { name: 'viber', label: 'Viber', value: me.viber, type: 'tel' },
      { name: 'telegram', label: 'Telegram', value: me.telegram, placeholder: '@username' },
      { name: 'experience', label: t('Years of experience'), value: me.experience ? String(me.experience) : '', type: 'number' },
      { name: 'about', label: t('About'), value: me.about, type: 'textarea', hint: t('A few lines about you and the areas you work in.') },
    ] satisfies ProfileField[] : []),
    { name: 'email', label: t('Email'), value: me.email, readOnly: true, hint: t('This is the email you sign in with.') },
  ];

  return (
    <div className="wrap dash dash--solo">
      <ProfileSettings
        name={me.name} avatar={me.avatar} verified={agent && user.verified} roleLine={roleLine} facts={[]}
        author={author ? { href: `/authors/${author.slug}`, role: author.role } : undefined}
        onSaved={(p) => {
          setMe((m) => ({ ...m, ...p, experience: 'experience' in p ? Number(p.experience) || 0 : m.experience }));
          // імʼя в рейці й меню береться з сесії на сервері
          if ('name' in p) router.refresh();
        }}
        onAvatar={(avatar) => { setMe((m) => ({ ...m, avatar })); router.refresh(); }}
        fields={fields}>
        {/* #verify — сюди веде крок «Get the verified badge» з чек-листа кабінету */}
        {agent && <VerificationCard id="verify" kind="agent" subjectId={me.id} name={me.name} verified={user.verified} onChanged={() => router.refresh()} />}
        {/* #business-card — електронна візитка з QR (сторінка /c/<id>) */}
        {/* як сторінка агента /agents/<id> виглядає у видачі Google — оновлюється після збереження імені чи «About» */}
        {agent && (
          <section className="pf-sec" id="google">
            <h2 className="pf-sec__title">{t('How you appear on Google')}</h2>
            <p className="small muted">{t('This is how your agent page shows up in Google search. It changes when you edit your name or About.')}</p>
            <GooglePreview build={(l) => agentSnippet({ id: me.id, name: me.name, agency: user.agency, about: me.about }, l)}
              hint={t('Write at least 70 characters in About to use your own words in Google instead of the standard line.')} />
          </section>
        )}
        {agent && <AgentCardPanel agentId={me.id} name={me.name} hasPhone={!!(me.phone || me.whatsapp)} />}
        {agent && <AgentBadgePanel agentId={me.id} />}
        <NotifySettings agent={agent} />
      </ProfileSettings>
    </div>
  );
}
