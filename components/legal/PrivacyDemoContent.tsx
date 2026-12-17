'use client';

import React from 'react';
import { useLocale } from 'i18n/LocaleProvider';

const PrivacyDemoContent: React.FC = () => {
  const { t } = useLocale();

  return (
    <div className="max-w-3xl mx-auto py-12 px-6 text-slate-800">
      <h1 className="text-3xl font-bold mb-6">{t('privacyDemo.title')}</h1>

      <DataControllerInfo />

      <p className="mb-4">{t('privacyDemo.intro')}</p>

      <h2 className="text-xl font-semibold mt-8 mb-3">
        {t('privacyDemo.sections.scope.title')}
      </h2>
      <p className="mb-4">{t('privacyDemo.sections.scope.text')}</p>

      <DataCollected />

      <h2 className="text-xl font-semibold mt-8 mb-3">
        {t('privacyDemo.sections.legalBasis.title')}
      </h2>
      <p className="mb-4">{t('privacyDemo.sections.legalBasis.text')}</p>

      <h2 className="text-xl font-semibold mt-8 mb-3">
        {t('privacyDemo.sections.purpose.title')}
      </h2>
      <p className="mb-4">{t('privacyDemo.sections.purpose.text')}</p>

      <h2 className="text-xl font-semibold mt-8 mb-3">
        {t('privacyDemo.sections.aiProcessing.title')}
      </h2>
      <p className="mb-4">{t('privacyDemo.sections.aiProcessing.text')}</p>

      <h2 className="text-xl font-semibold mt-8 mb-3">
        {t('privacyDemo.sections.aiConnector.title')}
      </h2>
      <p className="mb-4">{t('privacyDemo.sections.aiConnector.text')}</p>

      <h2 className="text-xl font-semibold mt-8 mb-3">
        {t('privacyDemo.sections.storage.title')}
      </h2>
      <p className="mb-4">{t('privacyDemo.sections.storage.text')}</p>

      <ThirdPartyServices />

      <h2 className="text-xl font-semibold mt-8 mb-3">
        {t('privacyDemo.sections.userRights.title')}
      </h2>
      <p className="mb-4">{t('privacyDemo.sections.userRights.text')}</p>

      <h2 className="text-xl font-semibold mt-8 mb-3">
        {t('privacyDemo.sections.security.title')}
      </h2>
      <p className="mb-4">{t('privacyDemo.sections.security.text')}</p>

      <h2 className="text-xl font-semibold mt-8 mb-3">
        {t('privacyDemo.sections.changes.title')}
      </h2>
      <p className="mb-4">{t('privacyDemo.sections.changes.text')}</p>

      <h2 className="text-xl font-semibold mt-8 mb-3">
        {t('privacyDemo.sections.contact.title')}
      </h2>
      <p className="mb-2">{t('privacyDemo.sections.contact.text')}</p>

      <a
        href="mailto:info@hrinno.hu"
        className="text-brand-600 underline hover:text-brand-800"
      >
        {t('privacyDemo.sections.contact.email')}
      </a>

      <p className="text-sm text-slate-500 mt-8">
        {t('privacyDemo.lastUpdated')}
      </p>
    </div>
  );
};

const DataCollected = () => {
  const { t } = useLocale();

  return (
    <div className="mt-8">
      <h2 className="text-xl font-semibold mb-3">
        {t('privacyDemo.sections.dataCollected.title')}
      </h2>
      <div className="space-y-3">
        {['account', 'employee', 'candidate', 'health', 'billing', 'technical'].map((key) => (
          <div key={key} className="border-l-4 border-slate-300 pl-4">
            <h3 className="font-semibold">
              {t(`privacyDemo.sections.dataCollected.categories.${key}.title`)}
            </h3>
            <p className="text-sm text-slate-600">
              {t(`privacyDemo.sections.dataCollected.categories.${key}.text`)}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
};

const ThirdPartyServices = () => {
  const { t } = useLocale();

  return (
    <div className="mt-8">
      <h2 className="text-xl font-semibold mb-3">
        {t('privacyDemo.sections.thirdParty.title')}
      </h2>
      <div className="space-y-3">
        {['supabase', 'openai', 'vercel', 'stripe', 'resend', 'calendly'].map((key) => (
          <div
            key={key}
            className={`border-l-4 pl-4 ${t(
              `privacyDemo.sections.thirdParty.items.${key}.color`
            )}`}
          >
            <h3 className="font-semibold">
              {t(`privacyDemo.sections.thirdParty.items.${key}.name`)}
            </h3>
            <p className="text-sm text-slate-600">
              {t(`privacyDemo.sections.thirdParty.items.${key}.desc`)} <br />
              <a
                href={t(`privacyDemo.sections.thirdParty.items.${key}.linkHref`)}
                className="text-brand-600 underline"
              >
                {t(`privacyDemo.sections.thirdParty.items.${key}.linkText`)}
              </a>
            </p>
          </div>
        ))}
      </div>

      <p className="text-sm text-slate-600 mt-4 bg-yellow-50 p-3 rounded">
        <strong>{t('privacyDemo.sections.thirdParty.noticeTitle')}</strong>{' '}
        {t('privacyDemo.sections.thirdParty.noticeText')}
      </p>
    </div>
  );
};

const DataControllerInfo = () => {
  const { t } = useLocale();

  return (
    <div className="bg-brand-50 border border-brand-200 rounded-lg p-4 mb-6">
      <h3 className="font-semibold text-brand-900 mb-2">
        {t('privacyDemo.sections.dataController.title')}
      </h3>
      <p className="text-sm text-brand-800">
        <strong>{t('privacyDemo.sections.dataController.nameLabel')}</strong>{' '}
        {t('privacyDemo.sections.dataController.name')} <br />
        <strong>{t('privacyDemo.sections.dataController.emailLabel')}</strong>{' '}
        {t('privacyDemo.sections.dataController.email')} <br />
        <strong>{t('privacyDemo.sections.dataController.addressLabel')}</strong>{' '}
        {t('privacyDemo.sections.dataController.address')} <br />
        <strong>
          {t('privacyDemo.sections.dataController.dpoLabel')}
        </strong>{' '}
        {t('privacyDemo.sections.dataController.dpo')}
      </p>
    </div>
  );
};

export default PrivacyDemoContent;
