import Dropdown from '../../components/shared/select/Dropdown';
import PlatformInput from '../platforms/components/PlatformInput';

export default function DownloadChoices({ label, options, value, onChange, clearable }) {
  const selected = options.some(option => option.value === value) ? value : '';
  return <div className="min-w-0 max-w-full">
    <Dropdown label={label} options={options} value={selected} onChange={onChange}
      inputComponent={PlatformInput} clearable={clearable} />
  </div>;
}
