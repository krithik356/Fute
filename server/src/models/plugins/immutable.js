// Makes a collection insert-only at the application layer: any update or delete throws.
// (DB-level protection would also need a restricted Mongo user; noted in README limitations.)
const BLOCKED = [
  'updateOne', 'updateMany', 'findOneAndUpdate', 'findOneAndReplace', 'replaceOne',
  'deleteOne', 'deleteMany', 'findOneAndDelete',
];

module.exports = function immutable(schema) {
  schema.pre('save', function (next) {
    if (!this.isNew) return next(new Error('This record is immutable and cannot be modified'));
    next();
  });
  schema.pre(BLOCKED, function (next) {
    next(new Error('This record is immutable and cannot be modified or deleted'));
  });
  schema.pre('deleteOne', { document: true, query: false }, function (next) {
    next(new Error('This record is immutable and cannot be deleted'));
  });
};
