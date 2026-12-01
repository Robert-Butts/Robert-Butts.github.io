# Tree Diagram
# Question: Which programs are most alike across cost, size, retention, and rating?
# Put this script and tree.csv in the same folder, then in RStudio choose
# Session > Set Working Directory > To Source File Location.
# Also needs: tidygraph, ggraph. Run install.packages(c("tidygraph", "ggraph")) once.

library(tidyverse)
library(tidygraph)
library(ggraph)

# ---- Gallery look: dark background, soft gray text ----
font <- "IBM Plex Sans"   # use "sans" if IBM Plex Sans is not installed
ink  <- "#8B97A7"

theme_gallery <- function() {
  theme_minimal(base_size = 16, base_family = font) +
    theme(
      plot.background  = element_rect(fill = "#161B23", color = NA),
      panel.grid       = element_line(color = "#222A34"),
      panel.grid.minor = element_blank(),
      text             = element_text(color = ink),
      axis.text        = element_text(color = ink),
      legend.position  = "top",
      legend.title     = element_blank(),
      plot.margin      = margin(24, 28, 18, 18)
    )
}

pal <- c("#46D6D1", "#75AADB", "#B79CFF")
k   <- 3   # how many groups to cut the tree into

df <- read_csv("tree.csv", show_col_types = FALSE)

# Put every measure on the same scale first. Otherwise cost, in dollars,
# would swamp a rating that only runs from 1 to 5.
scaled <- df |> column_to_rownames("program") |> scale()

# Hierarchical clustering: join the two closest programs, then the next two,
# and so on, until everything is one tree
tree  <- hclust(dist(scaled), method = "ward.D2")
group <- cutree(tree, k = k)

# Cut halfway between the last merges that keep k groups apart
cut_at <- mean(rev(tree$height)[c(k - 1, k)])

g <- as_tbl_graph(tree) |>
  activate(nodes) |>
  mutate(group = factor(group[label]))

p <- ggraph(g, layout = "dendrogram", height = height) +
  geom_hline(yintercept = cut_at, color = ink, linetype = "dashed", linewidth = 0.6) +
  geom_edge_elbow(color = "#5A6575", width = 0.9) +
  geom_node_point(aes(filter = leaf, color = group), size = 4.5) +
  geom_node_text(aes(filter = leaf, label = label, color = group),
                 hjust = 0, nudge_y = 0.25, family = font, size = 5) +
  annotate("text", x = 0.6, y = cut_at, label = paste("Cut here:", k, "groups"),
           color = ink, family = font, size = 4.2, hjust = 1.05) +
  coord_flip() +
  scale_y_reverse(breaks = 0:ceiling(max(tree$height)), expand = expansion(add = c(0.4, 2.6))) +
  scale_color_manual(values = pal, guide = "none") +
  labs(x = NULL, y = "Distance when two branches join",
       caption = "Programs that join near the right are the most alike. Sample values, not real data.") +
  theme_gallery() +
  theme(panel.grid = element_blank(), axis.text.y = element_blank(),
        plot.caption = element_text(color = ink, hjust = 0))

ggsave("tree.png", p, width = 9, height = 6, dpi = 200)
p
