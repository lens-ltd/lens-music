import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandItem,
    CommandList,
} from '@/components/ui/command';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { forwardRef, type ReactNode, useId, useMemo, useState } from 'react';
import { SkeletonLoader } from './Loader';
import { FieldError, FieldErrorsImpl, FieldValues, Merge } from 'react-hook-form';
import { InputErrorMessage } from '../feedbacks/ErrorLabels';

import { LuCheck, LuChevronsUpDown, LuSearch } from 'react-icons/lu';
import { useOptionalI18n } from '@/i18n/i18n';
import OptionalMark from './OptionalMark';

type Option = {
    label: string;
    value: string;
    disabled?: boolean;
    /** Secondary text shown muted after the label and matched by search (for example a calling code). */
    hint?: string;
};

interface ComboboxProps {
    options?: Option[];
    placeholder?: string;
    onChange?: (value: string) => void;
    label?: string;
    required?: boolean;
    labelClassName?: string;
    className?: string;
    inputClassName?: string;
    optionsClassName?: string;
    selectedValueClassName?: string;
    value?: string;
    defaultValue?: string;
    isLoading?: boolean;
    readOnly?: boolean;
    errorMessage?: string | FieldError | Merge<FieldError, FieldErrorsImpl<FieldValues>> | undefined;
    /** When set, the parent searches (for example on the server) and `options` are shown unfiltered. */
    onSearchChange?: (search: string) => void;
    disabled?: boolean;
    /** Accessible name for the trigger when there is no visible label. */
    ariaLabel?: string;
    /** What the closed trigger shows for the selected value, instead of its label. */
    triggerLabel?: ReactNode;
    /** Menu classes; replaces the default of matching the trigger's width. */
    contentClassName?: string;
    searchPlaceholder?: string;
    emptyText?: string;
}

const Combobox = forwardRef<HTMLDivElement, ComboboxProps>(
    (
        {
            options = [],
            placeholder,
            onChange,
            label,
            required,
            labelClassName,
            className,
            inputClassName,
            optionsClassName,
            selectedValueClassName,
            value,
            defaultValue,
            isLoading,
            readOnly,
            errorMessage,
            onSearchChange,
            disabled,
            ariaLabel,
            triggerLabel,
            contentClassName,
            searchPlaceholder,
            emptyText,
        },
        ref
    ) => {
        const i18n = useOptionalI18n();
        const t = i18n?.t ?? ((key: string) => ({
            'common.searchOptions': 'Search options',
            'common.noMatches': 'No matches. Try a different search.',
            'common.selectOption': 'Select option…',
        }[key] ?? key));
        const resolvedSearchPlaceholder = searchPlaceholder ?? t('common.searchOptions');
        const resolvedEmptyText = emptyText ?? t('common.noMatches');
        const [open, setOpen] = useState(false);
        // Controlled search with manual filtering so results never depend on
        // implicit cmdk store behavior.
        const [search, setSearch] = useState('');
        const generatedId = useId();
        const describedBy = errorMessage ? `${generatedId}-error` : undefined;
        // The visible label names the trigger, followed by the value it shows.
        const labelId = `${generatedId}-label`;
        const triggerId = `${generatedId}-trigger`;
        const selectedLabel = options.find((option) => option.value === value)?.label;

        const visibleOptions = useMemo(() => {
            const query = search.trim().toLowerCase();
            if (!query || onSearchChange) return options;
            return options.filter(
                (option) =>
                    option.label.toLowerCase().includes(query) ||
                    Boolean(option.hint?.toLowerCase().includes(query))
            );
        }, [options, search, onSearchChange]);

        // The search field is ours, so cmdk is not told when a search removes
        // the highlighted option. Fall back to the first match, or Enter
        // would do nothing.
        const [highlighted, setHighlighted] = useState('');
        const activeOption = visibleOptions.some(({ label: name }) => name === highlighted)
            ? highlighted
            : (visibleOptions.find((option) => !option.disabled)?.label ?? '');

        const updateSearch = (nextSearch: string) => {
            setSearch(nextSearch);
            onSearchChange?.(nextSearch);
        };

        const handleOpenChange = (nextOpen: boolean) => {
            setOpen(nextOpen);
            // Reset the query whenever the menu closes so the next open
            // starts from the full list.
            if (!nextOpen) updateSearch('');
        };

        const selectOption = (selectedValue: string) => {
            onChange?.(selectedValue);
            setOpen(false);
            updateSearch('');
        };

        return (
            <div className={cn('field-stack', labelClassName)}>
                {label ? (
                    <span className="field-label">
                        <span id={labelId}>{label}</span>{' '}
                        <OptionalMark required={required} />
                    </span>
                ) : null}
                <Popover
                    open={open}
                    onOpenChange={readOnly || disabled ? undefined : handleOpenChange}
                    modal
                >
                    <PopoverTrigger asChild className={cn('w-full', className)}>
                        {isLoading ? (
                            <SkeletonLoader type="input" />
                        ) : (
                            <button
                                type="button"
                                role="combobox"
                                aria-expanded={open}
                                aria-required={required || undefined}
                                aria-invalid={errorMessage ? true : undefined}
                                aria-describedby={describedBy}
                                aria-label={ariaLabel}
                                id={triggerId}
                                aria-labelledby={!ariaLabel && label ? `${labelId} ${triggerId}` : undefined}
                                disabled={readOnly || disabled}
                                className={cn(
                                    'field-chrome flex items-center justify-between gap-2 text-left',
                                    inputClassName,
                                    className,
                                )}
                            >
                                <span
                                    className={cn(
                                        'block min-w-0 flex-1 truncate',
                                        value
                                            ? selectedValueClassName
                                            : 'text-(--placeholder)',
                                    )}
                                >
                                    {value
                                        ? (triggerLabel ?? selectedLabel)
                                        : (placeholder || t('common.selectOption'))}
                                </span>
                                <LuChevronsUpDown className="size-4 shrink-0 text-(--muted)" aria-hidden="true" />
                            </button>
                        )}
                    </PopoverTrigger>
                    <PopoverContent
                        data-combobox-menu=""
                        className={cn(
                            'p-0',
                            contentClassName ||
                                'w-(--radix-popover-trigger-width) min-w-(--radix-popover-trigger-width)',
                        )}
                        align="start"
                        onOpenAutoFocus={(event) => {
                            // Let the popover FocusScope autofocus proceed
                            // deterministically to the search field below.
                            if (event.defaultPrevented) return;
                        }}
                        onCloseAutoFocus={(event) => {
                            event.preventDefault();
                        }}
                    >
                        <Command
                            ref={ref}
                            className="w-full"
                            shouldFilter={false}
                            value={activeOption}
                            onValueChange={setHighlighted}
                        >
                            {/* Plain controlled input: search state never
                                depends on cmdk store behavior, so typing and
                                filtering work identically on pages and in
                                modals. cmdk still owns list rendering,
                                arrow/enter selection, and the empty state. */}
                            <div className="flex items-center gap-2 border-b border-(--line) px-3" cmdk-input-wrapper="">
                                <LuSearch className="size-4 shrink-0 text-(--muted)" aria-hidden="true" />
                                <input
                                    value={search}
                                    onChange={(event) => updateSearch(event.target.value)}
                                    placeholder={resolvedSearchPlaceholder}
                                    aria-label={resolvedSearchPlaceholder}
                                    className={cn(
                                        'flex h-(--control-md) w-full bg-transparent type-body outline-none placeholder:text-(--placeholder) disabled:cursor-not-allowed disabled:opacity-50',
                                        inputClassName,
                                    )}
                                />
                            </div>
                            <CommandList className="w-full">
                                <CommandEmpty
                                    className={cn(
                                        'w-full py-4 text-center type-body text-(--muted)',
                                        optionsClassName,
                                    )}
                                >
                                    {resolvedEmptyText}
                                </CommandEmpty>
                                <CommandGroup className="w-full">
                                    {visibleOptions.map((option) => (
                                        <CommandItem
                                            key={option.value || option.label}
                                            defaultValue={defaultValue}
                                            disabled={option?.disabled}
                                            className="overflow-hidden"
                                            value={option.label}
                                            keywords={[option.value]}
                                            onSelect={() => selectOption(option.value)}
                                        >
                                            <p
                                                className={cn(
                                                    'min-w-0 flex-1 truncate',
                                                    option?.disabled && 'text-(--placeholder) cursor-not-allowed',
                                                    optionsClassName,
                                                )}
                                            >
                                                {option.label}
                                            </p>
                                            {option.hint ? (
                                                <span className="shrink-0 type-meta text-(--muted)">
                                                    {option.hint}
                                                </span>
                                            ) : null}
                                            <LuCheck
                                                className={cn(
                                                    'size-4 flex-none text-(--signal)',
                                                    value === option.value ? 'opacity-100' : 'opacity-0'
                                                )}
                                            />
                                        </CommandItem>
                                    ))}
                                </CommandGroup>
                            </CommandList>
                        </Command>
                    </PopoverContent>
                </Popover>
                {errorMessage && (
                    <InputErrorMessage id={describedBy} message={errorMessage} />
                )}
            </div>
        );
    }
);

Combobox.displayName = 'Combobox';

export default Combobox;
