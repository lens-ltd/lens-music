import { ChangeEvent, ReactNode, forwardRef, useEffect, useId, useImperativeHandle, useRef } from 'react';
import { cn } from '@/lib/utils';
import { InputErrorMessage } from '../feedbacks/ErrorLabels';
import {
  FieldError,
  FieldErrorsImpl,
  FieldValues,
  Merge,
} from 'react-hook-form';
import OptionalMark from './OptionalMark';

interface TextAreaProps {
  cols?: number;
  rows?: number;
  className?: string;
  defaultValue?: string | number | readonly string[] | undefined;
  resize?: boolean;
  onChange?: (e: ChangeEvent<HTMLTextAreaElement>) => void;
  placeholder?: string | undefined;
  required?: boolean;
  readonly?: boolean;
  onBlur?: () => void | undefined;
  label?: string | ReactNode;
  value?: string | number | readonly string[] | undefined;
  errorMessage?:
    | string
    | FieldError
    | Merge<FieldError, FieldErrorsImpl<FieldValues>>
    | undefined;
  name?: string;
}

const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(({
  cols = 50,
  rows = 5,
  className = '',
  defaultValue = undefined,
  resize = false,
  onChange,
  placeholder = undefined,
  required = false,
  readonly = false,
  onBlur,
  label = null,
  value,
  errorMessage,
  name,
}, forwarded) => {
  const ref = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(forwarded, () => ref.current as HTMLTextAreaElement);
  const generatedId = useId();
  const inputId = name || generatedId;
  const describedBy = errorMessage ? `${inputId}-error` : undefined;

  useEffect(() => {
    if (!defaultValue && !value && ref?.current) {
      ref.current.value = '';
    }
  }, [defaultValue, value]);

  return (
    <label className="field-stack">
      {label ? (
        <span className="field-label">
          {label}{' '}
          <OptionalMark required={required} readOnly={readonly} />
        </span>
      ) : null}
      <textarea
        id={inputId}
        cols={cols}
        rows={rows}
        ref={ref}
        name={name}
        value={value}
        readOnly={readonly}
        placeholder={placeholder}
        required={required}
        aria-invalid={errorMessage ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          'field-chrome h-auto min-h-[88px] resize-y p-3',
          !resize && 'resize-none',
          className,
        )}
        onChange={onChange}
        onBlur={onBlur}
        defaultValue={defaultValue}
      />
      {errorMessage && (
        <InputErrorMessage id={describedBy} message={errorMessage} />
      )}
    </label>
  );
});

TextArea.displayName = 'TextArea';

export default TextArea;
