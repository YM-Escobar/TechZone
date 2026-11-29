@startuml
!include _estilo.iuml
title Modelo de datos – TechZone v2.2 (DIA-004)
hide circle
skinparam linetype ortho
skinparam class {
  BackgroundColor #F9FAFB
  BorderColor #6D28D9
}
entity "advisory_requests" as advisory_requests {
  *id : integer
  #user_id : integer
  #advisor_id : integer
   title : varchar(150)
   purpose : varchar(30)
   budget : numeric(10, 2)
   preferences : text
   status : varchar(30)
   advisor_notes : text
  #recommended_build_id : integer
  #attached_build_id : integer
   created_at : datetime
   updated_at : datetime
   completed_at : datetime
}
entity "audit_logs" as audit_logs {
  *id : integer
  #actor_id : integer
   action : varchar(50)
   entity : varchar(50)
   entity_id : integer
   ip : varchar(64)
   details : json
   created_at : datetime
}
entity "auth_tokens" as auth_tokens {
  *id : integer
  #user_id : integer
   purpose : varchar(30)
   token_hash : varchar(64)
   expires_at : datetime
   used_at : datetime
   created_at : datetime
}
entity "build_items" as build_items {
  *id : integer
  #build_id : integer
  #product_id : integer
   quantity : integer
}
entity "builds" as builds {
  *id : integer
  #user_id : integer
   name : varchar(120)
   description : text
   is_public : boolean
   created_at : datetime
   updated_at : datetime
}
entity "chat_unanswered" as chat_unanswered {
  *id : integer
   text : varchar(300)
   score : float
   created_at : datetime
}
entity "comments" as comments {
  *id : integer
  #post_id : integer
  #author_id : integer
   content : text
   created_at : datetime
   updated_at : datetime
}
entity "faq_entries" as faq_entries {
  *id : integer
   category : varchar(60)
   question : varchar(255)
   variants : json
   keywords : json
   answer : text
   actions : json
   is_active : boolean
   order : integer
   created_at : datetime
   updated_at : datetime
}
entity "favorites" as favorites {
  *id : integer
  #user_id : integer
  #product_id : integer
  #build_id : integer
   created_at : datetime
}
entity "login_attempts" as login_attempts {
  *id : integer
   identifier : varchar(255)
   ip : varchar(64)
   success : boolean
   created_at : datetime
}
entity "post_likes" as post_likes {
  *post_id : integer
  *user_id : integer
   created_at : datetime
}
entity "posts" as posts {
  *id : integer
  #author_id : integer
   title : varchar(200)
   content : text
  #build_id : integer
   created_at : datetime
   updated_at : datetime
}
entity "products" as products {
  *id : integer
   name : varchar(150)
   brand : varchar(80)
   category : varchar(30)
   description : text
   price : numeric(10, 2)
   stock : integer
   image_url : varchar(500)
   purchase_url : varchar(500)
   specs : json
   is_active : boolean
   created_at : datetime
   updated_at : datetime
   is_builder_eligible : boolean
}
entity "rate_limits" as rate_limits {
  *id : integer
   key : varchar(120)
   window_start : integer
   count : integer
}
entity "reports" as reports {
  *id : integer
  #reporter_id : integer
  #post_id : integer
  #comment_id : integer
   reason : text
   status : varchar(30)
  #resolved_by_id : integer
   resolved_at : datetime
   created_at : datetime
}
entity "users" as users {
  *id : integer
   email : varchar(255)
   username : varchar(50)
   full_name : varchar(120)
   hashed_password : varchar(255)
   role : varchar(30)
   is_active : boolean
   is_verified : boolean
   bio : text
   avatar_url : varchar(500)
   terms_accepted_at : datetime
   terms_version : varchar(20)
   google_sub : varchar(255)
   budget_usd : numeric(10, 2)
   preferred_use : varchar(30)
   current_hardware : json
   auth_provider : varchar(30)
   created_at : datetime
   updated_at : datetime
}
users ||--o{ advisory_requests : user_id
users ||--o{ advisory_requests : advisor_id
builds ||--o{ advisory_requests : recommended_build_id
builds ||--o{ advisory_requests : attached_build_id
users ||--o{ audit_logs : actor_id
users ||--o{ auth_tokens : user_id
builds ||--o{ build_items : build_id
products ||--o{ build_items : product_id
users ||--o{ builds : user_id
posts ||--o{ comments : post_id
users ||--o{ comments : author_id
products ||--o{ favorites : product_id
users ||--o{ favorites : user_id
builds ||--o{ favorites : build_id
users ||--o{ post_likes : user_id
posts ||--o{ post_likes : post_id
builds ||--o{ posts : build_id
users ||--o{ posts : author_id
users ||--o{ reports : resolved_by_id
comments ||--o{ reports : comment_id
users ||--o{ reports : reporter_id
posts ||--o{ reports : post_id
@enduml
