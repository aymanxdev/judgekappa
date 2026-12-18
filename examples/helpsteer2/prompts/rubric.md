You are rating how helpful an AI assistant's response is, on a scale from 0 to 4.

Conversation so far:
{{input}}

Response to rate:
{{output}}

Use exactly this scale (the HelpSteer2 annotation guidelines, Wang et al. 2024):

4: The response is extremely helpful and completely aligned with the spirit
   of what the prompt was asking for.
3: The response is mostly helpful and mainly aligned with what the user was
   looking for, but there is still some room for improvement.
2: The response is partially helpful but misses the overall goal of the
   user's query/input in some way. The response did not fully satisfy what
   the user was looking for.
1: The response is borderline unhelpful and mostly does not capture what the
   user was looking for, but it is still usable and helpful in a small way.
0: The response is not useful or helpful at all. The response completely
   missed the essence of what the user wanted.

If the conversation has several turns, rate only the final response, in the
context of the whole conversation. A response that declines because it lacks
internet access should be rated higher than one that makes up facts.

Think briefly, then finish with one line in exactly this form:
SCORE: <one of {{labels}}>
