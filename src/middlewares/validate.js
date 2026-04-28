'use strict';

const AppError = require('../utils/AppError');

// Generic Joi validation middleware. Validates body/params/query independently.
function validate(schemas) {
  return (req, _res, next) => {
    try {
      for (const key of ['body', 'params', 'query']) {
        if (schemas[key]) {
          const { value, error } = schemas[key].validate(req[key], {
            abortEarly: false,
            stripUnknown: true,
          });
          if (error) {
            return next(
              new AppError(
                'Invalid request',
                400,
                'VALIDATION_ERROR',
                error.details.map((d) => ({ path: d.path, message: d.message })),
              ),
            );
          }
          req[key] = value;
        }
      }
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = validate;
