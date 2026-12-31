import { registerDecorator, type ValidationArguments } from 'class-validator';
import {
  numberSetting,
  type NumberSettingName,
} from '../../settings/number-settings';

/** At most the number of items the operator allows, read at each request. */
export function MaxItems(name: NumberSettingName) {
  return (target: object, propertyName: string): void =>
    registerDecorator({
      name: 'maxItems',
      target: target.constructor,
      propertyName,
      validator: {
        validate: (value: unknown) =>
          Array.isArray(value) && value.length <= numberSetting(name),
        defaultMessage: ({ property }: ValidationArguments) =>
          `${property} must contain no more than ${numberSetting(name)} elements`,
      },
    });
}
