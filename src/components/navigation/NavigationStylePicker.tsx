import { useId } from "react";
import { Check } from "lucide-react";
import { MobileNavPreview } from "./MobileNavigation";
import { navigationStyles, useNavigationPreference } from "@/store/useNavigationPreference";

export default function NavigationStylePicker() {
  const group = useId();
  const style = useNavigationPreference((state) => state.style);
  const setStyle = useNavigationPreference((state) => state.setStyle);

  return (
    <fieldset className="mm-nav-options">
      <legend>Navigation style</legend>
      <div className="mm-nav-option-grid">
        {navigationStyles.map((option) => (
          <label className="mm-nav-option" key={option.id}>
            <input
              type="radio"
              className="sr-only"
              name={group}
              value={option.id}
              checked={style === option.id}
              onChange={() => setStyle(option.id)}
              aria-label={option.name}
              aria-describedby={`${group}-${option.id}`}
            />
            <MobileNavPreview style={option.id} />
            <span className="mm-nav-option-title">
              {option.name}
              <span className="mm-nav-option-check" aria-hidden="true"><Check size={13} /></span>
            </span>
            <small id={`${group}-${option.id}`}>{option.description}</small>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
