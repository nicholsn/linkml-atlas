# How LinkML becomes a graph

A schema describes the kinds of records an archive accepts, while instance data tells us which films, people and credits it actually holds.

## Why a movie has more fields than its circle shows

Atlas borrows the class circles and labeled arrows of [WebVOWL](https://github.com/VisualDataWeb/WebVOWL). The instance cards and change markers are Atlas conventions. A dashed circle marks an abstract class. Dashed arrows point to a parent class or a mixin, a reusable set of features.

![Movie inherits from CreativeWork, links to an Organization through studio and connects to Person through ActedIn](../../figures/movie.svg)

The yellow panel shows up to three scalar or enumeration fields declared or refined on that class. A star marks a required field and `#` marks an identifier. Repeating every inherited field on every circle would make the source of a rule harder to see.

That distinction matters to an archivist asking what a movie submission needs. The full answer comes from the **effective fields** on Movie. Atlas uses LinkML’s SchemaView to combine imports, inheritance, mixins and class-specific rules.

| Required field on Movie | Origin of the rule |
| --- | --- |
| `id` | Entity supplies the identifier. |
| `name` | Entity uses the Named mixin, which supplies a required name. |
| `released` | CreativeWork allows an optional year. Movie tightens the rule to exactly one year. |

The **Classes** and **Slots** trees follow their respective `is_a` relationships. Mixins and slot groups appear separately. A global slot can have different rules on different classes. Two classes can also define unrelated local fields with the same spelling. The class that uses a field is part of the answer.

## What an arrow asks the record owner to supply

A field’s *range* describes the kind of value it accepts. A literal such as `runtime_minutes` holds a value directly. An enumeration such as LocationPredicate gives a set of choices. A class range connects two kinds of records.

For a class range, the form designer still needs to know how the records fit together.

- **Linked record.** The `studio` arrow points to Organization. Its `0..1` label allows a movie to refer to at most one studio. *After Rain* supplies the identifier `org:atlas`, which resolves to Atlas Films.
- **Embedded record.** The `locations` field allows zero or more LocationUse records inside a movie. One entry names Portland, says the film was `filmed_in` that place and adds the note “Riverfront scenes”.

The schema usually draws an inherited reference once, at its declaration. An instance of a subclass can still supply that link. A global slot that no class uses remains available in **Slots** without a corresponding arrow.

## When a relationship has its own facts

An acting credit connects a person to a movie. A performer can play several roles in the same film, so putting a single role on either endpoint would lose information. The Film model gives each credit a record of its own, called ActedIn.

![Two separate ActedIn arrows connect Mara Chen to After Rain, one for The Cartographer and one for Narrator](../../figures/credits.svg)

Atlas can present a relationship record with two clear participants as an amber arrow. This is the property graph view. The credit’s `subject` identifies the performer, its `object` identifies the movie, and `role` and `billing_order` are **edge properties**. A badge can show two values and a count of any others. The inspector holds the remaining details.

LocationUse has no separate subject field. Only one field in the model points to LocationUse, and it embeds the record, so Atlas can infer the enclosing movie as the subject. The `place` field supplies the object and `predicate` supplies the relationship label.

**Expand edges** exposes the relationship class and its participant links in the schema. Screening already has a circle because it connects a movie, a venue and a host. A single arrow would leave out a participant. Ambiguous roles also keep a relationship as a node.

A drawing helps people agree on a model. Checking whether a document satisfies all LinkML rules requires separate validation. The [Film tutorial](../tutorials/film.md) follows both credits, and the [input reference](../reference/inputs.md) explains which rules Atlas reads.
