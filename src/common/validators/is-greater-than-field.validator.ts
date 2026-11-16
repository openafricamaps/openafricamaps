import {
  registerDecorator,
  type ValidationArguments,
  type ValidationOptions,
} from 'class-validator';

/**
 * Valide qu'un champ numérique est supérieur ou égal à un autre champ du même
 * objet. Utilisé pour rejeter les bounding boxes inversées.
 */
export function IsGreaterThanField(
  otherField: string,
  validationOptions?: ValidationOptions,
) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isGreaterThanField',
      target: object.constructor,
      propertyName,
      constraints: [otherField],
      options: validationOptions,
      validator: {
        validate(value: unknown, args: ValidationArguments) {
          const other = (args.object as Record<string, unknown>)[
            args.constraints[0] as string
          ];
          if (typeof value !== 'number' || typeof other !== 'number')
            return true;
          return value >= other;
        },
        defaultMessage(args: ValidationArguments) {
          return `${args.property} doit être supérieur ou égal à ${args.constraints[0]}.`;
        },
      },
    });
  };
}
