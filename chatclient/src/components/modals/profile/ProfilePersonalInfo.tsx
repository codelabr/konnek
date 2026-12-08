import { useTranslation } from 'react-i18next';
import { clsx } from 'clsx';
import { DateInput } from '../../common/DateInput';
import { CustomSelect } from '../../common/CustomSelect';
import { ProfileFieldView, ProfileFieldEdit } from './ProfileFields';
import { formatProfileDate, getGenderText } from './profileUtils';
import type { Gender, User } from '../../../types';

interface ProfilePersonalInfoProps {
  user: User;
  isEditMode: boolean;
  dateOfBirth: string;
  setDateOfBirth: (value: string) => void;
  gender: Gender | '';
  setGender: (value: Gender | '') => void;
  phone: string;
  setPhone: (value: string) => void;
  email: string;
  setEmail: (value: string) => void;
}

/** "Personal information" section: read-only fields, sliding to inline inputs in edit mode. */
export function ProfilePersonalInfo({
  user,
  isEditMode,
  dateOfBirth,
  setDateOfBirth,
  gender,
  setGender,
  phone,
  setPhone,
  email,
  setEmail,
}: ProfilePersonalInfoProps) {
  const { t, i18n } = useTranslation();

  return (
    <div className="px-6 py-4 relative overflow-hidden">
      <h3 className="text-sm font-medium text-gray-500 mb-4">
        {t('userProfile.personalInfo')}
      </h3>

      <div className="relative">
        {/* View Mode */}
        <div
          className={clsx(
            'transition-all duration-300 ease-in-out',
            isEditMode
              ? '-translate-x-full opacity-0 absolute inset-0'
              : 'translate-x-0 opacity-100'
          )}
        >
          <div className="space-y-3">
            <ProfileFieldView
              label={t('userProfile.dateOfBirth')}
              value={formatProfileDate(user.dateOfBirth, i18n.language)}
            />
            <ProfileFieldView
              label={t('userProfile.gender')}
              value={getGenderText(user.gender, t)}
            />
            <ProfileFieldView
              label={t('userProfile.phone')}
              value={user.phone}
            />
            <ProfileFieldView
              label={t('userProfile.email')}
              value={user.email}
            />
          </div>
        </div>

        {/* Edit Mode */}
        <div
          className={clsx(
            'transition-all duration-300 ease-in-out',
            isEditMode
              ? 'translate-x-0 opacity-100'
              : 'translate-x-full opacity-0 absolute inset-0 pointer-events-none'
          )}
        >
          <div className="space-y-3">
            <ProfileFieldEdit label={t('userProfile.dateOfBirth')}>
              <DateInput
                value={dateOfBirth}
                onChange={setDateOfBirth}
                className="w-full py-1.5 text-sm font-semibold text-gray-900 bg-transparent border-0 border-b border-dashed border-gray-300 focus:border-brand-500 focus:outline-none transition-colors pr-6"
              />
            </ProfileFieldEdit>

            <ProfileFieldEdit label={t('userProfile.gender')}>
              <CustomSelect
                value={gender}
                onChange={(value) => setGender(value as Gender | '')}
                options={[
                  { value: '', label: t('userProfile.notSet') },
                  { value: 'MALE', label: t('userProfile.genderMale') },
                  { value: 'FEMALE', label: t('userProfile.genderFemale') },
                  { value: 'OTHER', label: t('userProfile.genderOther') },
                ]}
                variant="underline"
                className="w-full"
              />
            </ProfileFieldEdit>

            <ProfileFieldEdit label={t('userProfile.phone')}>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+84 xxx xxx xxx"
                className="w-full py-1.5 text-sm font-semibold text-gray-900 bg-transparent border-0 border-b border-dashed border-gray-300 focus:border-brand-500 focus:outline-none transition-colors placeholder:text-gray-400 placeholder:font-normal placeholder:italic"
              />
            </ProfileFieldEdit>

            <ProfileFieldEdit label={t('userProfile.email')}>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="email@example.com"
                className="w-full py-1.5 text-sm font-semibold text-gray-900 bg-transparent border-0 border-b border-dashed border-gray-300 focus:border-brand-500 focus:outline-none transition-colors placeholder:text-gray-400 placeholder:font-normal placeholder:italic"
              />
            </ProfileFieldEdit>
          </div>
        </div>
      </div>
    </div>
  );
}
